import { list, add, update } from '../../js/store.js';
import { formatLocalDate, groupByLocalDay, currentStreak, parseLocalDateInput } from '../../js/dates.js';

const COL = 'reading';
// Append-only log of reading sessions: {bookId, pagesRead, ts}. Kept separate
// from the book record (same mutable-state/append-only-log split used
// elsewhere, e.g. gym's sessions/sets) so pace and streaks can be computed
// without book.currentPage having to double as a history.
export const PROGRESS_COL = 'reading-progress';

export async function logProgress(book, pagesRead) {
  await add(PROGRESS_COL, { bookId: book.id, pagesRead });
  await update(COL, book.id, { currentPage: (book.currentPage || 0) + pagesRead });
}

function percentDone(book) {
  if (!book.pages || !book.currentPage) return null;
  return Math.min(100, Math.round((book.currentPage / book.pages) * 100));
}

async function today() {
  const books = await list(COL);
  const reading = books.filter((b) => b.status === 'reading');
  if (reading.length === 0) return null;
  reading.sort((a, b) => (b.startedAt || b.ts).localeCompare(a.startedAt || a.ts));
  const book = reading[0];
  const label = book.author ? `${book.title} — ${book.author}` : book.title;
  const pct = percentDone(book);
  return pct != null ? `${label} · ${pct}%` : label;
}

async function report(from, to) {
  const books = await list(COL);
  const finished = books.filter(
    (b) => b.status === 'done' && b.finishedAt && b.finishedAt >= from && b.finishedAt <= to
  );
  const progress = await list(PROGRESS_COL, { from, to });
  if (finished.length === 0 && progress.length === 0) return '';

  const lines = finished.map((b) => {
    const author = b.author ? ` — ${b.author}` : '';
    return `- ${b.title}${author} — finished ${formatLocalDate(b.finishedAt)}`;
  });
  const pagesRead = progress.reduce((sum, p) => sum + p.pagesRead, 0);
  if (pagesRead > 0) lines.push(`- Pages read: ${pagesRead}`);
  return `## 📚 Reading\n\n${lines.join('\n')}\n`;
}

async function history(from, to) {
  const books = await list(COL);
  const finished = books.filter(
    (b) => b.status === 'done' && b.finishedAt && b.finishedAt >= from && b.finishedAt <= to
  );
  const rows = finished
    .slice()
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .map((b) => ({ ts: b.finishedAt, primary: b.title, secondary: b.author || '' }));

  const progress = await list(PROGRESS_COL, { from, to });
  const byDay = groupByLocalDay(progress, (p) => p.pagesRead);
  const days = [...byDay.keys()].sort();
  const points = days.map((day) => ({ x: parseLocalDateInput(day), y: byDay.get(day) }));

  return {
    chart: points.length > 0 ? { type: 'bar', series: [{ label: 'Pages read', points }], yLabel: 'Pages' } : null,
    rows,
  };
}

async function highlights(from, to) {
  const progress = await list(PROGRESS_COL, { from, to });
  if (progress.length === 0) return [];

  const totalPages = progress.reduce((sum, p) => sum + p.pagesRead, 0);
  const daysActive = groupByLocalDay(progress).size;

  const allProgress = await list(PROGRESS_COL);
  const streak = currentStreak(new Set(groupByLocalDay(allProgress).keys()));

  const result = [{ label: 'Pages read', value: String(totalPages), detail: `${daysActive} days` }];
  if (streak > 0) result.push({ label: 'Reading streak', value: String(streak), detail: streak === 1 ? 'day' : 'days' });
  return result;
}

export default {
  id: 'reading',
  title: 'Reading',
  icon: '📚',
  path: './modules/reading/page.html',
  today,
  report,
  history,
  highlights,
};
