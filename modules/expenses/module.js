import { list, getSettings } from '../../js/store.js';
import { rangeForPreset } from '../../js/dates.js';

const COL = 'expenses';

export function formatMoney(amount, currency) {
  const symbol = currency === 'BRL' ? 'R$' : '$';
  return `${symbol}${amount.toFixed(2)}`;
}

function sumByCurrency(entries) {
  return entries.reduce((totals, e) => {
    totals[e.currency] = (totals[e.currency] || 0) + e.amount;
    return totals;
  }, {});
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
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return null;
  const totals = sumByCurrency(entries);
  const parts = [];
  if (totals.BRL) parts.push(formatMoney(totals.BRL, 'BRL'));
  if (totals.USD) parts.push(formatMoney(totals.USD, 'USD'));
  return parts.join(' · ');
}

async function report(from, to) {
  const entries = await list(COL, { from, to });
  if (entries.length === 0) return '';
  const lines = ['## 💰 Expenses', ''];
  for (const currency of ['BRL', 'USD']) {
    const currencyEntries = entries.filter((e) => e.currency === currency);
    if (currencyEntries.length === 0) continue;
    const total = currencyEntries.reduce((sum, e) => sum + e.amount, 0);
    lines.push(`**${currency}: ${formatMoney(total, currency)}**`);
    for (const [category, amount] of categoryBreakdown(currencyEntries)) {
      lines.push(`- ${category}: ${formatMoney(amount, currency)}`);
    }
    lines.push('');
  }
  const settings = await getSettings();
  if (settings.usdBrlRate) {
    const totalBRL = entries.filter((e) => e.currency === 'BRL').reduce((sum, e) => sum + e.amount, 0);
    const totalUSD = entries.filter((e) => e.currency === 'USD').reduce((sum, e) => sum + e.amount, 0);
    const combined = totalUSD + totalBRL / settings.usdBrlRate;
    lines.push(`Combined (approx, using manual rate ${settings.usdBrlRate} BRL/USD): ≈ ${formatMoney(combined, 'USD')}`);
  }
  return lines.join('\n');
}

export default {
  id: 'expenses',
  title: 'Expenses',
  icon: '💰',
  path: './modules/expenses/page.html',
  today,
  report,
};
