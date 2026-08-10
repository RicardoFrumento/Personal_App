import { list, add, update } from '../../js/store.js';
import { localDateKey, nowISO, parseLocalDateInput } from '../../js/dates.js';

// col:chores holds chore *definitions* — one mutable record per chore,
// updated in place as it's completed and rescheduled (matches the shape in
// the brief exactly). Completions are logged separately in col:chore-log,
// the same append-only-history-next-to-mutable-state split used everywhere
// else in this app (e.g. gym's sessions/sets, chess's rating + review log) —
// a single mutable `lastDoneAt` field can't reconstruct "how many times was
// this done in March," which report() needs.
export const COL = 'chores';
export const LOG_COL = 'chore-log';

const DAY_MS = 86400000;

export function computeNextDue(chore, completedAtIso) {
  const intervalMs = chore.intervalDays * DAY_MS;
  if (chore.rescheduleFrom === 'schedule') {
    const base = chore.dueAt ? new Date(chore.dueAt).getTime() : new Date(completedAtIso).getTime();
    return new Date(base + intervalMs).toISOString();
  }
  return new Date(new Date(completedAtIso).getTime() + intervalMs).toISOString();
}

export async function completeChore(chore) {
  const now = nowISO();
  if (chore.kind === 'once') {
    await update(COL, chore.id, { archived: true, lastDoneAt: now });
  } else {
    const dueAt = computeNextDue(chore, now);
    await update(COL, chore.id, { lastDoneAt: now, dueAt });
  }
  await add(LOG_COL, { choreId: chore.id, title: chore.title });
}

function bucketOf(chore, todayKey) {
  if (!chore.dueAt) return 3; // one-time, no date
  const dueKey = localDateKey(chore.dueAt);
  if (dueKey < todayKey) return 0; // overdue
  if (dueKey === todayKey) return 1; // due today
  return 2; // upcoming
}

// overdue first, then due today, then upcoming (soonest first), then
// undated one-time chores.
export function sortChores(chores) {
  const todayKey = localDateKey(nowISO());
  return chores.slice().sort((a, b) => {
    const ba = bucketOf(a, todayKey);
    const bb = bucketOf(b, todayKey);
    if (ba !== bb) return ba - bb;
    if (ba === 0 || ba === 2) return a.dueAt.localeCompare(b.dueAt);
    return a.title.localeCompare(b.title);
  });
}

async function today() {
  const chores = (await list(COL)).filter((c) => !c.archived);
  const todayKey = localDateKey(nowISO());
  const overdue = chores.filter((c) => c.dueAt && localDateKey(c.dueAt) < todayKey);
  const dueToday = chores.filter((c) => c.dueAt && localDateKey(c.dueAt) === todayKey);
  const dueCount = overdue.length + dueToday.length;
  if (dueCount === 0) return 'Nothing due';
  return `${dueCount} due · ${overdue.length} overdue`;
}

async function report(from, to) {
  const [chores, completions] = await Promise.all([list(COL), list(LOG_COL, { from, to })]);

  const overdueAtEnd = chores.filter((c) => !c.archived && c.dueAt && c.dueAt < to);

  const rangeDays = Math.max(1, (new Date(to) - new Date(from)) / DAY_MS);
  const fallingBehind = [];
  for (const c of chores.filter((ch) => ch.kind === 'recurring' && !ch.archived && ch.intervalDays > 0)) {
    const expected = rangeDays / c.intervalDays;
    if (expected < 1) continue;
    const actual = completions.filter((comp) => comp.choreId === c.id).length;
    if (actual < expected / 2) fallingBehind.push(c.title);
  }

  if (completions.length === 0 && overdueAtEnd.length === 0 && fallingBehind.length === 0) return '';

  const lines = ['## 🧹 Chores', '', `Completed: ${completions.length}`];
  if (overdueAtEnd.length > 0) lines.push(`Overdue at end of range: ${overdueAtEnd.map((c) => c.title).join(', ')}`);
  if (fallingBehind.length > 0) lines.push(`Falling behind (less than half the expected pace): ${fallingBehind.join(', ')}`);
  return lines.join('\n');
}

async function history(from, to) {
  const completions = await list(LOG_COL, { from, to });
  const rows = completions
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((c) => ({ ts: c.ts, primary: c.title, secondary: 'Completed' }));

  const byDay = new Map();
  for (const c of completions) {
    const key = localDateKey(c.ts);
    byDay.set(key, (byDay.get(key) || 0) + 1);
  }
  const days = [...byDay.keys()].sort();
  const points = days.map((day) => ({ x: parseLocalDateInput(day), y: byDay.get(day) }));

  return {
    chart: { type: 'bar', series: [{ label: 'Completions', points }], yLabel: 'Count' },
    rows,
  };
}

async function highlights(from, to) {
  const completions = await list(LOG_COL, { from, to });
  if (completions.length === 0) return [];

  const counts = new Map();
  for (const c of completions) counts.set(c.title, (counts.get(c.title) || 0) + 1);
  const [topTitle, topCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];

  return [
    { label: 'Chores completed', value: String(completions.length), detail: '' },
    { label: 'Most completed', value: topTitle, detail: `${topCount}×` },
  ];
}

export default {
  id: 'chores',
  title: 'Chores',
  icon: '🧹',
  path: './modules/chores/page.html',
  today,
  report,
  history,
  highlights,
};
