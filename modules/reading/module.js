import { list } from '../../js/store.js';
import { formatLocalDate } from '../../js/dates.js';

const COL = 'reading';

async function today() {
  const books = await list(COL);
  const reading = books.filter((b) => b.status === 'reading');
  if (reading.length === 0) return null;
  reading.sort((a, b) => (b.startedAt || b.ts).localeCompare(a.startedAt || a.ts));
  const book = reading[0];
  return book.author ? `${book.title} — ${book.author}` : book.title;
}

async function report(from, to) {
  const books = await list(COL);
  const finished = books.filter(
    (b) => b.status === 'done' && b.finishedAt && b.finishedAt >= from && b.finishedAt <= to
  );
  if (finished.length === 0) return '';
  const lines = finished.map((b) => {
    const author = b.author ? ` — ${b.author}` : '';
    return `- ${b.title}${author} — finished ${formatLocalDate(b.finishedAt)}`;
  });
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
  return { rows };
}

export default {
  id: 'reading',
  title: 'Reading',
  icon: '📚',
  path: './modules/reading/page.html',
  today,
  report,
  history,
};
