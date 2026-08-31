import { list } from '../../js/store.js';
import { rangeForPreset, formatLocalDate, groupByLocalDay, currentStreak } from '../../js/dates.js';

const COL = 'journal';

async function daysStreak() {
  const allEntries = await list(COL);
  const byDay = groupByLocalDay(allEntries);
  return currentStreak(new Set(byDay.keys()));
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return null;
  const streak = await daysStreak();
  return streak > 0 ? `Written today · 🔥${streak}` : 'Written today';
}

async function report(from, to) {
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return '';
  const sections = entries.map((e) => {
    const heading = e.title ? `${formatLocalDate(e.ts)} — ${e.title}` : formatLocalDate(e.ts);
    const tags = e.tags?.length ? `\n_${e.tags.join(', ')}_` : '';
    return `### ${heading}${tags}\n\n${e.text}`;
  });
  return `## 📔 Journal\n\n${sections.join('\n\n')}\n`;
}

async function history(from, to) {
  const entries = await list(COL, { from, to });
  const rows = entries
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((e) => ({ ts: e.ts, primary: e.title || 'Untitled entry', secondary: e.tags?.length ? e.tags.join(', ') : '' }));
  return { rows };
}

async function highlights(from, to) {
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return [];

  const byDay = groupByLocalDay(entries);
  const wordCounts = entries.map((e) => e.text.trim().split(/\s+/).filter(Boolean).length);
  const totalWords = wordCounts.reduce((sum, n) => sum + n, 0);

  const tagCounts = new Map();
  for (const e of entries) {
    for (const tag of e.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  const topTag = [...tagCounts.entries()].sort((a, b) => b[1] - a[1])[0];

  const result = [
    { label: 'Entries written', value: String(entries.length), detail: `${byDay.size} days` },
    { label: 'Words written', value: String(totalWords), detail: `avg ${Math.round(totalWords / entries.length)}/entry` },
  ];
  if (topTag) result.push({ label: 'Most used tag', value: topTag[0], detail: `${topTag[1]}×` });
  return result;
}

export default {
  id: 'journal',
  title: 'Journal',
  icon: '📔',
  path: './modules/journal/page.html',
  today,
  report,
  history,
  highlights,
};
