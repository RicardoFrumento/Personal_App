import { list } from '../../js/store.js';
import { rangeForPreset, formatLocalDate } from '../../js/dates.js';

const COL = 'journal';

async function today() {
  const { from, to } = rangeForPreset('today');
  const entries = await list(COL, { from, to });
  return entries.length > 0 ? 'Written today' : null;
}

async function report(from, to) {
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return '';
  const sections = entries.map((e) => {
    const heading = e.title ? `${formatLocalDate(e.ts)} — ${e.title}` : formatLocalDate(e.ts);
    const tags = e.tags?.length ? `\n_${e.tags.join(', ')}_` : '';
    return `### ${heading}${tags}\n\n${e.text}`;
  });
  return `## 📔 Journal\n\n${sections.join('\n\n')}\n`;
}

async function history(from, to) {
  const entries = await list(COL, { from, to });
  const rows = entries
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((e) => ({ ts: e.ts, primary: e.title || 'Untitled entry', secondary: e.tags?.length ? e.tags.join(', ') : '' }));
  return { rows };
}

export default {
  id: 'journal',
  title: 'Journal',
  icon: '📔',
  path: './modules/journal/page.html',
  today,
  report,
  history,
};
