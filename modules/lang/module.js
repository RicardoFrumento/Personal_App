import { list, getMeta, setMeta, getSettings } from '../../js/store.js';
import { rangeForPreset, groupByLocalDay, currentStreak, parseLocalDateInput } from '../../js/dates.js';

export const COL = 'lang';

export const SESSION_SIZE = 10; // per language — French and English caps are independent
export const MAX_BOX = 5;
export const BOX_INTERVALS_DAYS = [1, 2, 4, 8, 16]; // index 0 = box 1

export const LANGUAGES = {
  fr: { code: 'fr', name: 'French', speechLang: 'fr-FR', flag: '🇫🇷' },
  en: { code: 'en', name: 'English', speechLang: 'en-US', flag: '🇺🇸' },
};

// Boxes 1-2: recognition (target language shown first). Box 3+: production
// (Portuguese shown first, recall the target language before revealing).
export function directionForBox(box) {
  return box >= 3 ? 'production' : 'recognition';
}

export function leitnerUpdate(currentBox, result, now = new Date()) {
  const box = result === 'good' ? Math.min(currentBox + 1, MAX_BOX) : 1;
  const intervalDays = BOX_INTERVALS_DAYS[box - 1];
  const dueAt = new Date(now.getTime() + intervalDays * 86400000).toISOString();
  return { box, dueAt };
}

export function remainingSessionSlots(reviewsTodayCount) {
  return Math.max(0, SESSION_SIZE - reviewsTodayCount);
}

export function selectSession(sentences, cards, remainingSlots) {
  const now = Date.now();
  const due = Object.entries(cards)
    .filter(([, c]) => new Date(c.dueAt).getTime() <= now)
    .sort((a, b) => new Date(a[1].dueAt).getTime() - new Date(b[1].dueAt).getTime())
    .map(([id]) => id);

  const seenIds = new Set(Object.keys(cards));
  const fresh = sentences.filter((s) => !seenIds.has(s.id)).map((s) => s.id);

  const sessionIds = [...due];
  for (const id of fresh) {
    if (sessionIds.length >= remainingSlots) break;
    sessionIds.push(id);
  }
  return sessionIds.slice(0, remainingSlots);
}

export async function getActiveLanguages() {
  const settings = await getSettings();
  const active = Array.isArray(settings.activeLanguages)
    ? settings.activeLanguages.filter((l) => LANGUAGES[l])
    : [];
  return active.length > 0 ? active : ['fr'];
}

// meta:langCards = { fr: { [sentenceId]: {box, dueAt, seen} }, en: {...} }
export async function getLangCards(lang) {
  const all = await getMeta('langCards', {});
  return all[lang] || {};
}

export async function setLangCards(lang, cards) {
  const all = await getMeta('langCards', {});
  await setMeta('langCards', { ...all, [lang]: cards });
}

async function langStreak(lang, allRecords) {
  const byDay = groupByLocalDay(allRecords.filter((r) => r.lang === lang));
  return currentStreak(new Set(byDay.keys()));
}

async function today() {
  const activeLangs = await getActiveLanguages();
  const { from, to } = rangeForPreset('today');
  const [reviewsToday, allRecords] = await Promise.all([list(COL, { from, to }), list(COL)]);

  const parts = await Promise.all(activeLangs.map(async (lang) => {
    const count = reviewsToday.filter((r) => r.lang === lang).length;
    const label = lang.toUpperCase();
    const streak = await langStreak(lang, allRecords);
    const streakStr = streak > 0 ? ` 🔥${streak}` : '';
    const progress = count >= SESSION_SIZE ? 'done' : `${count}/${SESSION_SIZE}`;
    return `${label} ${progress}${streakStr}`;
  }));
  return parts.length > 0 ? parts.join(' · ') : null;
}

async function report(from, to) {
  const activeLangs = await getActiveLanguages();
  const [rangeRecords, allRecords, allCards] = await Promise.all([
    list(COL, { from, to }),
    list(COL),
    getMeta('langCards', {}),
  ]);

  const sections = [];
  for (const lang of activeLangs) {
    const langRange = rangeRecords.filter((r) => r.lang === lang);
    if (langRange.length === 0) continue;

    const reviewed = langRange.length;
    const good = langRange.filter((r) => r.result === 'good').length;
    const goodShare = Math.round((good / reviewed) * 100);

    const langAll = allRecords.filter((r) => r.lang === lang);
    const firstSeenAt = new Map();
    for (const r of langAll) {
      if (!firstSeenAt.has(r.sentenceId)) firstSeenAt.set(r.sentenceId, r.ts);
    }
    const newCount = [...firstSeenAt.values()].filter((ts) => ts >= from && ts <= to).length;

    const cards = allCards[lang] || {};
    const boxCounts = [0, 0, 0, 0, 0];
    for (const c of Object.values(cards)) boxCounts[c.box - 1] += 1;

    const name = LANGUAGES[lang]?.name || lang;
    sections.push(
      [
        `**${name}**`,
        `- Reviewed: ${reviewed}`,
        `- New sentences introduced: ${newCount}`,
        `- Good: ${goodShare}%`,
        `- Box distribution: ${boxCounts.map((n, i) => `box ${i + 1}: ${n}`).join(', ')}`,
      ].join('\n')
    );
  }

  if (sections.length === 0) return '';
  return `## 🗣️ Language\n\n${sections.join('\n\n')}\n`;
}

async function history(from, to) {
  const activeLangs = await getActiveLanguages();
  const records = await list(COL, { from, to });

  const rows = records
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((r) => ({
      ts: r.ts,
      primary: `${LANGUAGES[r.lang]?.flag || ''} ${r.result === 'good' ? 'Good' : 'Again'}`,
      secondary: `Box ${r.box}`,
    }));

  const series = [];
  for (const lang of activeLangs) {
    const langRecords = records.filter((r) => r.lang === lang);
    if (langRecords.length === 0) continue;
    const byDay = groupByLocalDay(langRecords);
    const days = [...byDay.keys()].sort();
    const points = days.map((day) => ({ x: parseLocalDateInput(day), y: byDay.get(day) }));
    series.push({ label: LANGUAGES[lang].name, points });
  }

  return {
    chart: series.length > 0 ? { type: 'line', series, yLabel: 'Reviews' } : null,
    rows,
  };
}

async function highlights(from, to) {
  const activeLangs = await getActiveLanguages();
  const records = await list(COL, { from, to });
  if (records.length === 0) return [];

  const good = records.filter((r) => r.result === 'good').length;
  const goodShare = Math.round((good / records.length) * 100);
  const result = [{ label: 'Sentences reviewed', value: String(records.length), detail: `${goodShare}% good` }];

  for (const lang of activeLangs) {
    const n = records.filter((r) => r.lang === lang).length;
    if (n > 0) result.push({ label: LANGUAGES[lang].name, value: String(n), detail: 'reviewed' });
  }
  return result;
}

export default {
  id: 'lang',
  title: 'Language',
  icon: '🗣️',
  path: './modules/lang/page.html',
  today,
  report,
  history,
  highlights,
};
