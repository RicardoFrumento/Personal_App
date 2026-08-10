import { list, getSettings } from '../../js/store.js';
import { rangeForPreset } from '../../js/dates.js';

const COL = 'expenses';

export const INCOME_CATEGORIES = ['salary', 'contract', 'freelance', 'reimbursement', 'other'];

export function formatMoney(amount, currency) {
  const symbol = currency === 'BRL' ? 'R$' : '$';
  return `${symbol}${amount.toFixed(2)}`;
}

// Signed variant for net figures — puts the minus before the symbol
// ("-R$45.50") instead of after it, which is what amount.toFixed(2) alone
// would produce on a negative number.
export function formatNet(amount, currency) {
  const symbol = currency === 'BRL' ? 'R$' : '$';
  const sign = amount < 0 ? '-' : '';
  return `${sign}${symbol}${Math.abs(amount).toFixed(2)}`;
}

// { BRL: {income, expense, net}, USD: {...} } — amounts are always stored
// positive; the sign lives entirely in `type`.
export function totalsByCurrency(entries) {
  const totals = {};
  for (const e of entries) {
    if (!totals[e.currency]) totals[e.currency] = { income: 0, expense: 0 };
    totals[e.currency][e.type === 'income' ? 'income' : 'expense'] += e.amount;
  }
  for (const currency of Object.keys(totals)) {
    totals[currency].net = totals[currency].income - totals[currency].expense;
  }
  return totals;
}

function categoryBreakdown(entries) {
  const byCategory = new Map();
  for (const e of entries) {
    const key = e.category || 'Uncategorized';
    byCategory.set(key, (byCategory.get(key) || 0) + e.amount);
  }
  return byCategory;
}

async function today() {
  const { from, to } = rangeForPreset('today');
  const entries = (await list(COL, { from, to })).filter((e) => e.type !== 'income');
  if (entries.length === 0) return null;
  const totals = totalsByCurrency(entries);
  const parts = [];
  if (totals.BRL) parts.push(formatMoney(totals.BRL.expense, 'BRL'));
  if (totals.USD) parts.push(formatMoney(totals.USD.expense, 'USD'));
  return parts.join(' · ');
}

async function report(from, to) {
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return '';
  const totals = totalsByCurrency(entries);
  const lines = ['## 💰 Expenses', ''];
  for (const currency of ['BRL', 'USD']) {
    const t = totals[currency];
    if (!t) continue;
    lines.push(`**${currency}**`);
    lines.push(`- Income: ${formatMoney(t.income, currency)}`);
    lines.push(`- Expenses: ${formatMoney(t.expense, currency)}`);
    lines.push(`- Net: ${formatNet(t.net, currency)}`);
    const expenseEntries = entries.filter((e) => e.currency === currency && e.type !== 'income');
    if (expenseEntries.length > 0) {
      lines.push('  Expense categories:');
      for (const [category, amount] of categoryBreakdown(expenseEntries)) {
        lines.push(`  - ${category}: ${formatMoney(amount, currency)}`);
      }
    }
    lines.push('');
  }
  const settings = await getSettings();
  if (settings.usdBrlRate) {
    const netBRL = totals.BRL?.net || 0;
    const netUSD = totals.USD?.net || 0;
    const combined = netUSD + netBRL / settings.usdBrlRate;
    lines.push(`Combined net (approx, using manual rate ${settings.usdBrlRate} BRL/USD): ${formatNet(combined, 'USD')}`);
  }
  return lines.join('\n');
}

async function history(from, to) {
  const entries = await list(COL, { from, to });
  const rows = entries
    .slice()
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .map((e) => ({
      ts: e.ts,
      primary: `${e.type === 'income' ? '+' : '-'}${formatMoney(e.amount, e.currency)} — ${e.category || 'Uncategorized'}`,
      secondary: e.currency,
    }));

  // Per-currency monthly net — kept as separate series, never combined into
  // one number, matching the two-ledger rule everywhere else in this module.
  const byMonth = {};
  for (const e of entries) {
    const monthKey = e.ts.slice(0, 7); // "YYYY-MM"
    if (!byMonth[e.currency]) byMonth[e.currency] = new Map();
    const m = byMonth[e.currency];
    if (!m.has(monthKey)) m.set(monthKey, { income: 0, expense: 0 });
    m.get(monthKey)[e.type === 'income' ? 'income' : 'expense'] += e.amount;
  }
  const series = [];
  for (const currency of ['BRL', 'USD']) {
    const m = byMonth[currency];
    if (!m) continue;
    const months = [...m.keys()].sort();
    const points = months.map((mo) => {
      const { income, expense } = m.get(mo);
      const [y, mm] = mo.split('-').map(Number);
      return { x: new Date(y, mm - 1, 1), y: income - expense };
    });
    series.push({ label: `${currency} net`, points });
  }

  return {
    chart: series.length > 0 ? { type: 'line', series, yLabel: 'Net' } : null,
    rows,
  };
}

export default {
  id: 'expenses',
  title: 'Expenses',
  icon: '💰',
  path: './modules/expenses/page.html',
  today,
  report,
  history,
};
