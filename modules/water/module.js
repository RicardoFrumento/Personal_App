import { list, getSettings } from '../../js/store.js';
import { rangeForPreset, localDateKey } from '../../js/dates.js';

const COL = 'water';
export const DEFAULT_GOAL_ML = 2000;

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

export default {
  id: 'water',
  title: 'Water',
  icon: '💧',
  path: './modules/water/page.html',
  today,
  report,
};
