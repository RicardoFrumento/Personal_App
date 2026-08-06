import { list, getMeta } from '../../js/store.js';
import { rangeForPreset } from '../../js/dates.js';

export const COL = 'french';

export const SESSION_SIZE = 10;
export const MAX_BOX = 5;
export const BOX_INTERVALS_DAYS = [1, 2, 4, 8, 16]; // index 0 = box 1

// Boxes 1-2: recognition (French shown first). Box 3+: production
// (Portuguese shown first, recall French before revealing).
export function directionForBox(box) {
  return box >= 3 ? 'production' : 'recognition';
}

// Again always resets to box 1. Good advances one box, capped at 5.
export function leitnerUpdate(currentBox, result, now = new Date()) {
  const box = result === 'good' ? Math.min(currentBox + 1, MAX_BOX) : 1;
  const intervalDays = BOX_INTERVALS_DAYS[box - 1];
  const dueAt = new Date(now.getTime() + intervalDays * 86400000).toISOString();
  return { box, dueAt };
}

export function remainingSessionSlots(reviewsTodayCount) {
  return Math.max(0, SESSION_SIZE - reviewsTodayCount);
}

// `sentences` is data/french.json, already sorted easiest-first. `cards` is
// meta:frenchCards, { [sentenceId]: { box, dueAt, seen } }. Due cards
// (earliest due first) fill the session before any new sentence is pulled
// in, in difficulty order — never denormalized, always derived fresh.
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

export async function getCards() {
  return getMeta('frenchCards', {});
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const reviewsToday = await list(COL, { from, to });
  if (reviewsToday.length >= SESSION_SIZE) return 'Done for today';
  const cards = await getCards();
  const now = Date.now();
  const dueCount = Object.values(cards).filter((c) => new Date(c.dueAt).getTime() <= now).length;
  return `${reviewsToday.length}/${SESSION_SIZE} · ${dueCount} due`;
}

async function report(from, to) {
  const rangeRecords = await list(COL, { from, to });
  if (rangeRecords.length === 0) return '';

  const reviewed = rangeRecords.length;
  const good = rangeRecords.filter((r) => r.result === 'good').length;
  const goodShare = Math.round((good / reviewed) * 100);

  const allRecords = await list(COL); // ascending by ts
  const firstSeenAt = new Map();
  for (const r of allRecords) {
    if (!firstSeenAt.has(r.sentenceId)) firstSeenAt.set(r.sentenceId, r.ts);
  }
  const newCount = [...firstSeenAt.values()].filter((ts) => ts >= from && ts <= to).length;

  const cards = await getCards();
  const boxCounts = [0, 0, 0, 0, 0];
  for (const c of Object.values(cards)) boxCounts[c.box - 1] += 1;

  const lines = [
    `Reviewed: ${reviewed}`,
    `New sentences introduced: ${newCount}`,
    `Good: ${goodShare}%`,
    `Box distribution: ${boxCounts.map((n, i) => `box ${i + 1}: ${n}`).join(', ')}`,
  ];
  return `## 🇫🇷 French\n\n${lines.join('\n')}\n`;
}

export default {
  id: 'french',
  title: 'French',
  icon: '🇫🇷',
  path: './modules/french/page.html',
  today,
  report,
};
