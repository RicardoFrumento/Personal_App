import { list } from '../../js/store.js';
import { rangeForPreset } from '../../js/dates.js';

export const COL = 'guitar';

// Curated beginner "one-minute changes" pairs — the drill only draws from
// this fixed list (not the full ~30-chord combinatorial space), so recent-
// score weighting and the "not attempted this period" report line stay
// meaningful instead of drowning in hundreds of never-tried combinations.
export const PRACTICE_PAIRS = [
  ['A', 'D'], ['A', 'E'], ['Am', 'C'], ['Am', 'Em'], ['Am', 'F'],
  ['C', 'D'], ['C', 'F'], ['C', 'G'], ['D', 'Em'], ['D', 'G'],
  ['E', 'Em'], ['Em', 'G'],
];

function pairKey(pair) {
  return pair.join('-');
}

function pairLabel(pair) {
  return `${pair[0]}↔${pair[1]}`;
}

// Weighted toward pairs with the lowest recent scores — never pure random,
// and never strictly "always the worst" either, so the drill surfaces weak
// pairs without hammering the same one forever.
export function pickWeightedPair(records) {
  const scored = PRACTICE_PAIRS.map((pair) => {
    const attempts = records
      .filter((r) => r.kind === 'changes' && pairKey(r.pair) === pairKey(pair))
      .slice(-3);
    const score = attempts.length ? attempts.reduce((sum, r) => sum + r.count, 0) / attempts.length : 0;
    return { pair, score };
  });
  // Shuffle before the score sort so ties (e.g. every pair still at 0 on
  // first use) don't always resolve to the same declaration order — a
  // stable sort would otherwise pick from the same fixed first half forever.
  for (let i = scored.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [scored[i], scored[j]] = [scored[j], scored[i]];
  }
  scored.sort((a, b) => a.score - b.score);
  const poolSize = Math.max(1, Math.ceil(scored.length / 2));
  const pool = scored.slice(0, poolSize);
  return pool[Math.floor(Math.random() * pool.length)].pair;
}

export function personalBest(records, pair) {
  const attempts = records.filter((r) => r.kind === 'changes' && pairKey(r.pair) === pairKey(pair));
  return attempts.length ? Math.max(...attempts.map((r) => r.count)) : 0;
}

export function lastAttempts(records, pair, n = 10) {
  return records
    .filter((r) => r.kind === 'changes' && pairKey(r.pair) === pairKey(pair))
    .slice(-n);
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const records = await list(COL, { from, to });
  if (records.length === 0) return 'Not practiced';

  const parts = [];
  const practiceMs = records.filter((r) => r.kind === 'practice').reduce((sum, r) => sum + r.durationMs, 0);
  if (practiceMs > 0) parts.push(`${Math.round(practiceMs / 60000)} min`);

  const changes = records.filter((r) => r.kind === 'changes');
  if (changes.length > 0) {
    const best = changes.reduce((a, b) => (b.count > a.count ? b : a));
    parts.push(`${pairLabel(best.pair)} best ${best.count}`);
  }

  return parts.length > 0 ? parts.join(' · ') : 'Not practiced';
}

async function report(from, to) {
  const all = await list(COL);
  const rangeRecords = all.filter((r) => r.ts >= from && r.ts <= to);
  if (rangeRecords.length === 0) return '';

  const lines = ['## 🎸 Guitar', ''];
  let hasContent = false;

  const practiceMs = rangeRecords.filter((r) => r.kind === 'practice').reduce((sum, r) => sum + r.durationMs, 0);
  if (practiceMs > 0) {
    lines.push(`Practice time: ${Math.round(practiceMs / 60000)} min`);
    hasContent = true;
  }

  const trainerRecords = rangeRecords.filter((r) => r.kind === 'trainer' && r.completed);
  if (trainerRecords.length > 0) {
    const bestByChordSet = new Map();
    for (const r of trainerRecords) {
      const key = r.chords.join('-');
      const cur = bestByChordSet.get(key);
      if (!cur || r.bpm > cur.bpm) bestByChordSet.set(key, r);
    }
    lines.push('Best clean tempo:');
    for (const [, r] of bestByChordSet) lines.push(`- ${r.chords.join('–')}: ${r.bpm} BPM`);
    hasContent = true;
  }

  const changesRecords = rangeRecords.filter((r) => r.kind === 'changes');
  if (changesRecords.length > 0) {
    const improvements = [];
    for (const pair of PRACTICE_PAIRS) {
      const key = pairKey(pair);
      const inRange = changesRecords.filter((r) => pairKey(r.pair) === key);
      if (inRange.length === 0) continue;
      const bestInRange = Math.max(...inRange.map((r) => r.count));
      const before = all.filter((r) => r.kind === 'changes' && pairKey(r.pair) === key && r.ts < from);
      const baseline = before.length ? Math.max(...before.map((r) => r.count)) : 0;
      const improvement = bestInRange - baseline;
      if (improvement > 0) improvements.push({ pair, improvement, bestInRange });
    }
    improvements.sort((a, b) => b.improvement - a.improvement);
    if (improvements.length > 0) {
      lines.push('Most improved:');
      for (const i of improvements.slice(0, 3)) {
        lines.push(`- ${pairLabel(i.pair)}: +${i.improvement} (now ${i.bestInRange})`);
      }
      hasContent = true;
    }

    const attemptedKeys = new Set(changesRecords.map((r) => pairKey(r.pair)));
    const notAttempted = PRACTICE_PAIRS.filter((pair) => !attemptedKeys.has(pairKey(pair)));
    if (notAttempted.length > 0) {
      lines.push(`Not attempted this period: ${notAttempted.map(pairLabel).join(', ')}`);
      hasContent = true;
    }
  }

  return hasContent ? lines.join('\n') : '';
}

async function history(from, to) {
  const records = (await list(COL, { from, to })).slice().sort((a, b) => b.ts.localeCompare(a.ts));

  const rows = records.map((r) => {
    if (r.kind === 'practice') {
      const detail = [r.bpm ? `${r.bpm} BPM` : null, r.note].filter(Boolean).join(' — ');
      return { ts: r.ts, primary: `Practice — ${Math.round(r.durationMs / 60000)} min`, secondary: detail };
    }
    if (r.kind === 'changes') {
      return { ts: r.ts, primary: `${pairLabel(r.pair)} — ${r.count} changes`, secondary: '' };
    }
    return {
      ts: r.ts,
      primary: `${r.chords.join('–')} @ ${r.bpm} BPM`,
      secondary: r.completed ? `Completed ${r.bars} bars` : `Stopped at bar ${r.bars}`,
    };
  });

  const changesPoints = records
    .filter((r) => r.kind === 'changes')
    .slice()
    .reverse()
    .map((r) => ({ x: new Date(r.ts), y: r.count }));

  return {
    chart: changesPoints.length > 0 ? { type: 'line', series: [{ label: 'One-minute changes', points: changesPoints }], yLabel: 'Count' } : null,
    rows,
  };
}

async function highlights(from, to) {
  const rangeRecords = (await list(COL, { from, to }));
  if (rangeRecords.length === 0) return [];

  const result = [];

  const practiceMs = rangeRecords.filter((r) => r.kind === 'practice').reduce((sum, r) => sum + r.durationMs, 0);
  if (practiceMs > 0) result.push({ label: 'Practice time', value: `${Math.round(practiceMs / 60000)} min`, detail: '' });

  const changesRecords = rangeRecords.filter((r) => r.kind === 'changes');
  if (changesRecords.length > 0) {
    const best = changesRecords.reduce((a, b) => (b.count > a.count ? b : a));
    result.push({ label: 'Best one-minute changes', value: String(best.count), detail: pairLabel(best.pair) });
  }

  const trainerRecords = rangeRecords.filter((r) => r.kind === 'trainer' && r.completed);
  if (trainerRecords.length > 0) {
    const best = trainerRecords.reduce((a, b) => (b.bpm > a.bpm ? b : a));
    result.push({ label: 'Fastest clean progression', value: `${best.bpm} BPM`, detail: best.chords.join('–') });
  }

  return result;
}

export default {
  id: 'guitar',
  title: 'Guitar',
  icon: '🎸',
  path: './modules/guitar/page.html',
  today,
  report,
  history,
  highlights,
};
