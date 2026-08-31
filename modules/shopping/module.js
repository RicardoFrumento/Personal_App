import { list, getMeta, setMeta, update, remove } from '../../js/store.js';
import { groupByLocalDay, parseLocalDateInput } from '../../js/dates.js';

const COL = 'shopping';
export const DEFAULT_LIST = 'Shopping';
const LISTS_META_KEY = 'shoppingLists';

export async function getLists() {
  const lists = await getMeta(LISTS_META_KEY, [DEFAULT_LIST]);
  return lists.length > 0 ? lists : [DEFAULT_LIST];
}

export async function addList(name) {
  const lists = await getLists();
  if (lists.includes(name)) return lists;
  const next = [...lists, name];
  await setMeta(LISTS_META_KEY, next);
  return next;
}

// Renames the list itself and every item tagged with it, so history/report
// keep attributing past items to the same (renamed) list.
export async function renameList(oldName, newName) {
  const lists = await getLists();
  await setMeta(LISTS_META_KEY, lists.map((l) => (l === oldName ? newName : l)));
  const items = await list(COL);
  for (const item of items.filter((i) => i.list === oldName)) {
    await update(COL, item.id, { list: newName });
  }
}

// Deleting a list deletes its items too — callers should confirm first.
// Refuses to delete the last remaining list (there must always be one).
export async function deleteList(name) {
  const lists = await getLists();
  if (lists.length <= 1) return false;
  await setMeta(LISTS_META_KEY, lists.filter((l) => l !== name));
  const items = await list(COL);
  for (const item of items.filter((i) => i.list === name)) {
    await remove(COL, item.id);
  }
  return true;
}

function itemsByList(items, name) {
  return items.filter((i) => i.list === name);
}

async function today() {
  const items = await list(COL);
  if (items.length === 0) return null;
  const done = items.filter((i) => i.checked).length;
  return `${items.length} items · ${done} done`;
}

async function report(from, to) {
  const [items, lists] = await Promise.all([list(COL, { from, to }), getLists()]);
  if (items.length === 0) return '';

  const sections = [];
  for (const name of lists) {
    const listItems = itemsByList(items, name);
    if (listItems.length === 0) continue;
    const lines = listItems.map((i) => {
      const qty = i.quantity ? ` (${i.quantity})` : '';
      const cat = i.category ? ` — ${i.category}` : '';
      return `- [${i.checked ? 'x' : ' '}] ${i.name}${qty}${cat}`;
    });
    sections.push(`**${name}**\n${lines.join('\n')}`);
  }
  if (sections.length === 0) return '';
  return `## 🛒 Shopping\n\n${sections.join('\n\n')}\n`;
}

// "History" here means checked-off events, since shopping items are deleted
// (not archived) once cleared — see the note on "Clear checked" in page.html.
async function history(from, to) {
  const items = await list(COL);
  const checkedInRange = items.filter((i) => i.checkedAt && i.checkedAt >= from && i.checkedAt <= to);
  const rows = checkedInRange
    .slice()
    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))
    .map((i) => ({ ts: i.checkedAt, primary: i.name, secondary: i.list }));

  const byDay = groupByLocalDay(checkedInRange.map((i) => ({ ts: i.checkedAt })));
  const days = [...byDay.keys()].sort();
  const points = days.map((day) => ({ x: parseLocalDateInput(day), y: byDay.get(day) }));

  return {
    chart: points.length > 0 ? { type: 'bar', series: [{ label: 'Checked off', points }], yLabel: 'Items' } : null,
    rows,
  };
}

async function highlights(from, to) {
  const items = await list(COL, { from, to });
  const added = items.length;
  const allItems = await list(COL);
  const checkedInRange = allItems.filter((i) => i.checkedAt && i.checkedAt >= from && i.checkedAt <= to);
  if (added === 0 && checkedInRange.length === 0) return [];

  const result = [];
  if (checkedInRange.length > 0) result.push({ label: 'Items checked off', value: String(checkedInRange.length), detail: '' });
  if (added > 0) result.push({ label: 'Items added', value: String(added), detail: '' });
  return result;
}

export default {
  id: 'shopping',
  title: 'Shopping',
  icon: '🛒',
  path: './modules/shopping/page.html',
  today,
  report,
  history,
  highlights,
};
