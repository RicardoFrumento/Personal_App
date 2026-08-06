import { list } from '../../js/store.js';

const COL = 'shopping';

async function today() {
  const items = await list(COL);
  if (items.length === 0) return null;
  const done = items.filter((i) => i.checked).length;
  return `${items.length} items · ${done} done`;
}

async function report(from, to) {
  const items = await list(COL, { from, to });
  if (items.length === 0) return '';
  const lines = items.map((i) => {
    const qty = i.quantity ? ` (${i.quantity})` : '';
    const cat = i.category ? ` — ${i.category}` : '';
    return `- [${i.checked ? 'x' : ' '}] ${i.name}${qty}${cat}`;
  });
  return `## 🛒 Shopping\n\n${lines.join('\n')}\n`;
}

export default {
  id: 'shopping',
  title: 'Shopping',
  icon: '🛒',
  path: './modules/shopping/page.html',
  today,
  report,
};
