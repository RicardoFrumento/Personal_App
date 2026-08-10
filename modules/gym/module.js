import { list } from '../../js/store.js';
import { rangeForPreset, formatLocalDate } from '../../js/dates.js';

export const EXERCISES_COL = 'gym-exercises';
export const SESSIONS_COL = 'gym-sessions';
export const SETS_COL = 'gym-sets';

const KG_PER_LB = 0.453592;
function toKg(weight, unit) {
  return unit === 'lb' ? weight * KG_PER_LB : weight;
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const sets = await list(SETS_COL, { from, to });
  if (sets.length === 0) return null;
  const exerciseIds = new Set(sets.map((s) => s.exerciseId));
  return `${sets.length} set${sets.length === 1 ? '' : 's'} · ${exerciseIds.size} exercise${exerciseIds.size === 1 ? '' : 's'}`;
}

async function report(from, to) {
  const sessions = await list(SESSIONS_COL, { from, to });
  if (sessions.length === 0) return '';
  const allSets = await list(SETS_COL);
  const exercises = await list(EXERCISES_COL);
  const exerciseName = (id) => exercises.find((e) => e.id === id)?.name || 'Unknown exercise';

  const lines = [];
  for (const session of sessions) {
    const sessionSets = allSets.filter((s) => s.sessionId === session.id);
    const gradeStr = session.grade ? ` ${'★'.repeat(session.grade)}` : '';
    lines.push(`### ${formatLocalDate(session.ts)}${gradeStr}`);
    if (sessionSets.length === 0) {
      lines.push('_No sets logged._');
      continue;
    }
    const byExercise = new Map();
    for (const s of sessionSets) {
      if (!byExercise.has(s.exerciseId)) byExercise.set(s.exerciseId, []);
      byExercise.get(s.exerciseId).push(s);
    }
    for (const [exerciseId, sets] of byExercise) {
      const setsStr = sets.map((s) => `${s.weight}${s.unit}×${s.reps}`).join(', ');
      lines.push(`- ${exerciseName(exerciseId)}: ${setsStr}`);
    }
  }
  return `## 🏋️ Gym\n\n${lines.join('\n')}\n`;
}

async function highlights(from, to) {
  const sessions = (await list(SESSIONS_COL, { from, to })).filter((s) => s.endedAt);
  if (sessions.length === 0) return [];

  const allSets = await list(SETS_COL);
  const rangeIds = new Set(sessions.map((s) => s.id));
  const rangeSets = allSets.filter((s) => rangeIds.has(s.sessionId));
  const totalVolumeKg = Math.round(rangeSets.reduce((sum, s) => sum + toKg(s.weight, s.unit) * s.reps, 0));

  const result = [
    { label: 'Sessions', value: String(sessions.length), detail: `${rangeSets.length} sets logged` },
    { label: 'Total volume', value: `${totalVolumeKg} kg`, detail: '' },
  ];

  const graded = sessions.filter((s) => s.grade);
  if (graded.length > 0) {
    const avgGrade = (graded.reduce((sum, s) => sum + s.grade, 0) / graded.length).toFixed(1);
    result.push({ label: 'Average grade', value: `${avgGrade} ★`, detail: `${graded.length} rated` });
  }
  return result;
}

export default {
  id: 'gym',
  title: 'Gym',
  icon: '🏋️',
  path: './modules/gym/page.html',
  today,
  report,
  highlights,
};
