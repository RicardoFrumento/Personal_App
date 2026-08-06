import { list } from '../../js/store.js';
import { rangeForPreset } from '../../js/dates.js';

const COL = 'focus';

function formatHoursMinutes(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}`;
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const sessions = await list(COL, { from, to });
  if (sessions.length === 0) return null;
  const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMin, 0);
  return `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${formatHoursMinutes(totalMinutes)}`;
}

async function report(from, to) {
  const sessions = await list(COL, { from, to });
  if (sessions.length === 0) return '';
  const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMin, 0);
  const lines = sessions.map((s) => `- ${s.durationMin}m${s.tag ? ` — ${s.tag}` : ''}`);
  return `## 🎯 Focus\n\n${sessions.length} sessions · ${formatHoursMinutes(totalMinutes)} total\n\n${lines.join('\n')}\n`;
}

export default {
  id: 'focus',
  title: 'Focus',
  icon: '🎯',
  path: './modules/focus/page.html',
  today,
  report,
};
