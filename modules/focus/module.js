import { list } from '../../js/store.js';
import { rangeForPreset, groupByLocalDay, currentStreak, parseLocalDateInput } from '../../js/dates.js';

const COL = 'focus';

function formatHoursMinutes(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}`;
}

async function daysStreak() {
  const allSessions = await list(COL);
  const byDay = groupByLocalDay(allSessions);
  return currentStreak(new Set(byDay.keys()));
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const sessions = await list(COL, { from, to });
  if (sessions.length === 0) return null;
  const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMin, 0);
  const streak = await daysStreak();
  const streakStr = streak > 0 ? ` · 🔥${streak}` : '';
  return `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${formatHoursMinutes(totalMinutes)}${streakStr}`;
}

async function report(from, to) {
  const sessions = await list(COL, { from, to });
  if (sessions.length === 0) return '';
  const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMin, 0);
  const lines = sessions.map((s) => `- ${s.durationMin}m${s.tag ? ` — ${s.tag}` : ''}`);
  return `## 🎯 Focus\n\n${sessions.length} sessions · ${formatHoursMinutes(totalMinutes)} total\n\n${lines.join('\n')}\n`;
}

async function history(from, to) {
  const sessions = await list(COL, { from, to });
  const rows = sessions
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((s) => ({ ts: s.ts, primary: formatHoursMinutes(s.durationMin), secondary: s.tag || '' }));

  const byDay = groupByLocalDay(sessions, (s) => s.durationMin);
  const days = [...byDay.keys()].sort();
  const points = days.map((day) => ({ x: parseLocalDateInput(day), y: byDay.get(day) }));

  return {
    chart: { type: 'bar', series: [{ label: 'Focus', points }], yLabel: 'Minutes' },
    rows,
  };
}

async function highlights(from, to) {
  const sessions = await list(COL, { from, to });
  if (sessions.length === 0) return [];

  const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMin, 0);
  const longest = sessions.reduce((a, b) => (b.durationMin > a.durationMin ? b : a));

  return [
    { label: 'Total focus time', value: formatHoursMinutes(totalMinutes), detail: `${sessions.length} sessions` },
    { label: 'Longest session', value: formatHoursMinutes(longest.durationMin), detail: longest.tag || '' },
  ];
}

export default {
  id: 'focus',
  title: 'Focus',
  icon: '🎯',
  path: './modules/focus/page.html',
  today,
  report,
  history,
  highlights,
};
