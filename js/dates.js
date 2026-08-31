// Every timestamp is stored as an ISO 8601 UTC string. This module owns every
// conversion between stored UTC and displayed local time, and every
// day-boundary calculation. Nothing else in the app should do date math.

export function nowISO() {
  return new Date().toISOString();
}

export function startOfLocalDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfLocalDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function startOfLocalMonth(d = new Date()) {
  const x = new Date(d);
  x.setDate(1);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addMonths(d, n) {
  const x = new Date(d);
  x.setDate(1);
  x.setMonth(x.getMonth() + n);
  return x;
}

export function endOfLocalMonth(d = new Date()) {
  return endOfLocalDay(addDays(addMonths(startOfLocalMonth(d), 1), -1));
}

export function monthLabel(d) {
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long' });
}

export function startOfLocalYear(d = new Date()) {
  const x = new Date(d);
  x.setMonth(0, 1);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addYears(d, n) {
  const x = new Date(d);
  x.setFullYear(x.getFullYear() + n);
  return x;
}

export function endOfLocalYear(d = new Date()) {
  return endOfLocalDay(addDays(addYears(startOfLocalYear(d), 1), -1));
}

export function yearLabel(d) {
  return String(d.getFullYear());
}

// Local-day key, e.g. "2026-08-05". Used for grouping and streaks.
export function localDateKey(iso) {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isSameLocalDay(isoA, isoB) {
  return localDateKey(isoA) === localDateKey(isoB);
}

// Parse a "YYYY-MM-DD" string (e.g. from <input type="date">) as a local
// calendar date. `new Date(str)` parses that format as UTC, which shifts
// the calendar day for any timezone west of UTC — avoid it everywhere else.
export function parseLocalDateInput(value) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// { from, to } as ISO UTC strings spanning the given local-day range,
// suitable for passing to store.list(col, { from, to }).
export function rangeToISO(fromLocalDate, toLocalDate) {
  return {
    from: startOfLocalDay(fromLocalDate).toISOString(),
    to: endOfLocalDay(toLocalDate).toISOString(),
  };
}

export function rangeForPreset(preset, customFrom, customTo) {
  const today = new Date();
  switch (preset) {
    case 'today':
      return rangeToISO(today, today);
    case '7d':
      return rangeToISO(addDays(today, -6), today);
    case '30d':
      return rangeToISO(addDays(today, -29), today);
    case 'month':
      return rangeToISO(startOfLocalMonth(today), today);
    case 'custom':
      return rangeToISO(parseLocalDateInput(customFrom), parseLocalDateInput(customTo));
    default:
      throw new Error(`Unknown date range preset: ${preset}`);
  }
}

// Sum records into one number per local day: Map<"YYYY-MM-DD", number>,
// insertion-ordered by first occurrence (sort the keys yourself for a
// chronological list). `valueFn` defaults to a plain count per record.
export function groupByLocalDay(records, valueFn = () => 1) {
  const byDay = new Map();
  for (const r of records) {
    const key = localDateKey(r.ts);
    byDay.set(key, (byDay.get(key) || 0) + valueFn(r));
  }
  return byDay;
}

// Length of the current run of qualifying days, counting back from today.
// `qualifyingDayKeys` is a Set of "YYYY-MM-DD" local-day keys (e.g. the keys
// of a groupByLocalDay() map that met some threshold). If today doesn't
// qualify yet, counting starts from yesterday instead — so a streak doesn't
// visibly drop to 0 before today is over.
export function currentStreak(qualifyingDayKeys) {
  let cursor = new Date();
  if (!qualifyingDayKeys.has(localDateKey(cursor.toISOString()))) {
    cursor = addDays(cursor, -1);
  }
  let streak = 0;
  while (qualifyingDayKeys.has(localDateKey(cursor.toISOString()))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function formatLocalDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatLocalTime(iso) {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatLocalDateTime(iso) {
  return `${formatLocalDate(iso)} ${formatLocalTime(iso)}`;
}
