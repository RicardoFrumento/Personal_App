// Mood is not a module page — just a one-tap row on the home screen and an
// entry in history.html / review.html. It has no `path` and isn't in
// js/registry.js, so it never appears in the tile grid or in report.html.
import { list, add, update } from '../../js/store.js';

export const COL = 'mood';

export const LEVELS = [
  { value: 1, emoji: '😞', label: 'Rough' },
  { value: 2, emoji: '🙁', label: 'Low' },
  { value: 3, emoji: '😐', label: 'Okay' },
  { value: 4, emoji: '🙂', label: 'Good' },
  { value: 5, emoji: '😄', label: 'Great' },
];

export function levelFor(value) {
  return LEVELS.find((l) => l.value === value);
}

export async function todaysEntry() {
  const todayKey = new Date().toDateString();
  const entries = await list(COL);
  return entries.find((e) => new Date(e.ts).toDateString() === todayKey) || null;
}

export async function logMood(value) {
  const existing = await todaysEntry();
  if (existing) return update(COL, existing.id, { value });
  return add(COL, { value });
}

async function history(from, to) {
  const entries = await list(COL, { from, to });
  const rows = entries
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((e) => ({ ts: e.ts, primary: `${levelFor(e.value)?.emoji || ''} ${levelFor(e.value)?.label || e.value}`, secondary: '' }));

  const points = entries
    .slice()
    .sort((a, b) => a.ts.localeCompare(b.ts))
    .map((e) => ({ x: new Date(e.ts), y: e.value }));

  return {
    chart: { type: 'line', series: [{ label: 'Mood', points }], yLabel: 'Mood' },
    rows,
  };
}

export default {
  id: 'mood',
  title: 'Mood',
  icon: '🙂',
  history,
};
