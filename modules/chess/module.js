import { list, getMeta, getSettings } from '../../js/store.js';
import { rangeForPreset } from '../../js/dates.js';

export const COL = 'chess';

export const DEFAULT_RATING = 1200;
export const DEFAULT_DAILY_CAP = 3;
export const RATING_BAND = 150;
export const RATING_BAND_MAX = 2000; // widening stops here — the whole pool is exhausted well before this
const K_FACTOR_EARLY = 32;
const K_FACTOR_LATE = 16;
const EARLY_PUZZLE_COUNT = 30;

// Plain Elo update against the puzzle's own (fixed) rating. `priorAttempts`
// is the solver's total attempt count *before* this one — the first 30
// lifetime attempts use the larger K-factor, everything after uses the
// smaller one.
export function eloUpdate(currentRating, puzzleRating, solved, priorAttempts) {
  const k = priorAttempts < EARLY_PUZZLE_COUNT ? K_FACTOR_EARLY : K_FACTOR_LATE;
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - currentRating) / 400));
  const actual = solved ? 1 : 0;
  return Math.round(currentRating + k * (actual - expected));
}

export async function getRating() {
  return getMeta('chessRating', DEFAULT_RATING);
}

export async function getDailyCap() {
  const settings = await getSettings();
  return settings.chessDailyCap || DEFAULT_DAILY_CAP;
}

// Sample from puzzles within an increasingly wide band around the current
// rating, excluding anything already attempted. Never returns a puzzle
// whose id is in `historyIds`, and never pads with a repeat — if the whole
// eligible pool is exhausted this returns null and the caller shows that
// plainly rather than looping forever.
export function pickPuzzle(puzzles, currentRating, historyIds, repertoireMode) {
  let pool = repertoireMode ? puzzles.filter((p) => p.opening) : puzzles;
  pool = pool.filter((p) => !historyIds.has(p.id));
  if (pool.length === 0) return null;

  let band = RATING_BAND;
  let candidates = pool.filter((p) => Math.abs(p.rating - currentRating) <= band);
  while (candidates.length === 0 && band < RATING_BAND_MAX) {
    band += RATING_BAND;
    candidates = pool.filter((p) => Math.abs(p.rating - currentRating) <= band);
  }
  if (candidates.length === 0) candidates = pool;

  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const attemptsToday = await list(COL, { from, to });
  const dailyCap = await getDailyCap();
  if (attemptsToday.length >= dailyCap) return 'Done for today';
  const solvedToday = attemptsToday.filter((r) => r.result === 'solved').length;
  const rating = await getRating();
  return `${solvedToday}/${dailyCap} · ${rating}`;
}

async function report(from, to) {
  const all = await list(COL); // ascending by ts
  const rangeRecords = all.filter((r) => r.ts >= from && r.ts <= to);
  if (rangeRecords.length === 0) return '';

  const before = all.filter((r) => r.ts < from);
  const ratingStart = before.length ? before[before.length - 1].ratingAfter : DEFAULT_RATING;
  const ratingEnd = rangeRecords[rangeRecords.length - 1].ratingAfter;
  const ratingChange = ratingEnd - ratingStart;

  const attempted = rangeRecords.length;
  const solved = rangeRecords.filter((r) => r.result === 'solved').length;
  const solveRate = Math.round((solved / attempted) * 100);

  const themeStats = new Map();
  for (const r of rangeRecords) {
    for (const theme of r.themes || []) {
      if (!themeStats.has(theme)) themeStats.set(theme, { attempted: 0, solved: 0 });
      const s = themeStats.get(theme);
      s.attempted += 1;
      if (r.result === 'solved') s.solved += 1;
    }
  }
  const worstThemes = [...themeStats.entries()]
    .map(([theme, s]) => ({ theme, rate: s.solved / s.attempted, attempted: s.attempted }))
    .sort((a, b) => a.rate - b.rate || b.attempted - a.attempted)
    .slice(0, 3);

  const lines = [
    `Attempted: ${attempted}`,
    `Solve rate: ${solveRate}%`,
    `Rating: ${ratingChange >= 0 ? '+' : ''}${ratingChange} (${ratingStart} → ${ratingEnd})`,
  ];
  if (worstThemes.length > 0) {
    lines.push('Weakest themes:');
    for (const t of worstThemes) lines.push(`- ${t.theme}: ${Math.round(t.rate * 100)}% (${t.attempted} attempted)`);
  }
  return `## ♟️ Chess\n\n${lines.join('\n')}\n`;
}

async function history(from, to) {
  const records = (await list(COL)).filter((r) => r.ts >= from && r.ts <= to);
  const rows = records
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((r) => ({
      ts: r.ts,
      primary: `${r.result === 'solved' ? 'Solved' : 'Missed'}${r.themes?.length ? ` — ${r.themes.join(', ')}` : ''}`,
      secondary: `Rating ${r.ratingAfter}`,
    }));

  const points = records
    .slice()
    .sort((a, b) => a.ts.localeCompare(b.ts))
    .map((r) => ({ x: new Date(r.ts), y: r.ratingAfter }));

  return {
    chart: { type: 'line', series: [{ label: 'Rating', points }], yLabel: 'Rating' },
    rows,
  };
}

async function highlights(from, to) {
  const all = await list(COL);
  const rangeRecords = all.filter((r) => r.ts >= from && r.ts <= to);
  if (rangeRecords.length === 0) return [];

  const before = all.filter((r) => r.ts < from);
  const ratingStart = before.length ? before[before.length - 1].ratingAfter : DEFAULT_RATING;
  const ratingEnd = rangeRecords[rangeRecords.length - 1].ratingAfter;
  const change = ratingEnd - ratingStart;
  const solved = rangeRecords.filter((r) => r.result === 'solved').length;
  const solveRate = Math.round((solved / rangeRecords.length) * 100);

  return [
    { label: 'Puzzles attempted', value: String(rangeRecords.length), detail: `${solveRate}% solved` },
    { label: 'Rating change', value: `${change >= 0 ? '+' : ''}${change}`, detail: `${ratingStart} → ${ratingEnd}` },
  ];
}

export default {
  id: 'chess',
  title: 'Chess',
  icon: '♟️',
  path: './modules/chess/page.html',
  today,
  report,
  history,
  highlights,
};
