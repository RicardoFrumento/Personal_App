import { list, getSettings } from '../../js/store.js';
import { rangeForPreset, localDateKey, parseLocalDateInput } from '../../js/dates.js';

const COL = 'water';
export const DEFAULT_GOAL_ML = 3500;

export async function goalMl() {
  const settings = await getSettings();
  return settings.waterGoalMl || DEFAULT_GOAL_ML;
}

export function litersLabel(ml) {
  return (ml / 1000).toFixed(1);
}

async function today() {
  const goal = await goalMl();
  const { from, to } = rangeForPreset('today');
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return null;
  const total = entries.reduce((sum, e) => sum + e.amountMl, 0);
  return `${litersLabel(total)} / ${litersLabel(goal)} L`;
}

async function report(from, to) {
  const goal = await goalMl();
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return '';
  const byDay = new Map();
  for (const e of entries) {
    const key = localDateKey(e.ts);
    byDay.set(key, (byDay.get(key) || 0) + e.amountMl);
  }
  const days = [...byDay.keys()].sort();
  const lines = days.map((day) => {
    const total = byDay.get(day);
    const met = total >= goal ? ' ✓' : '';
    return `- ${day}: ${litersLabel(total)} L / ${litersLabel(goal)} L${met}`;
  });
  return `## 💧 Water\n\n${lines.join('\n')}\n`;
}

async function history(from, to) {
  const goal = await goalMl();
  const entries = await list(COL, { from, to });
  const byDay = new Map();
  for (const e of entries) {
    const key = localDateKey(e.ts);
    byDay.set(key, (byDay.get(key) || 0) + e.amountMl);
  }
  const days = [...byDay.keys()].sort();

  const rows = days
    .slice()
    .reverse()
    .map((day) => {
      const total = byDay.get(day);
      return {
        ts: parseLocalDateInput(day).toISOString(),
        primary: `${litersLabel(total)} L`,
        secondary: total >= goal ? 'Goal met' : `Goal ${litersLabel(goal)} L`,
      };
    });

  const points = days.map((day) => ({ x: parseLocalDateInput(day), y: byDay.get(day) }));

  return {
    chart: { type: 'bar', series: [{ label: 'Water', points }], yLabel: 'mL' },
    rows,
  };
}

async function highlights(from, to) {
  const goal = await goalMl();
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return [];

  const byDay = new Map();
  for (const e of entries) {
    const key = localDateKey(e.ts);
    byDay.set(key, (byDay.get(key) || 0) + e.amountMl);
  }
  const days = [...byDay.values()];
  const metCount = days.filter((v) => v >= goal).length;
  const avg = Math.round(days.reduce((sum, v) => sum + v, 0) / days.length);

  return [
    { label: 'Days goal met', value: `${metCount}/${days.length}`, detail: `Goal ${litersLabel(goal)} L` },
    { label: 'Average daily intake', value: `${litersLabel(avg)} L`, detail: '' },
  ];
}

export default {
  id: 'water',
  title: 'Water',
  icon: '💧',
  path: './modules/water/page.html',
  today,
  report,
  history,
  highlights,
};
