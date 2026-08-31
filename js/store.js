// Thin wrapper over idb-keyval. One key per collection: `col:<moduleId>`,
// holding an array of records. Everything else in the app goes through
// list/add/update/remove/dump/restore — nothing touches idb-keyval directly.

import { createStore, get, set, del, keys } from './vendor/idb-keyval.js';

export const CURRENT_SCHEMA_VERSION = 3;

const SCHEMA_KEY = 'meta:schemaVersion';
const SETTINGS_KEY = 'meta:settings';
const dbStore = createStore('personal-app', 'kv');

function colKey(col) {
  return `col:${col}`;
}

// Migration hook: migrations[N] upgrades from schema version N-1 to N.
// Each migration must be safe to run more than once — a partial failure
// (browser closed mid-migration) means the next boot retries it from
// scratch, since schemaVersion only advances after migrate() resolves.
const migrations = {
  2: async (store) => {
    // Every col:expenses record gains type: 'expense' (income didn't exist
    // before this schema version, so every existing record is an expense).
    const expensesKey = colKey('expenses');
    const expenses = await get(expensesKey, store);
    if (expenses) {
      const migrated = expenses.map((r) => (r.type ? r : { ...r, type: 'expense' }));
      await set(expensesKey, migrated, store);
    }

    // col:french -> col:lang, each record gains lang: 'fr'. Merge by id so
    // re-running this after a partial failure (or a stale merge-import that
    // resurrected col:french) doesn't duplicate anything.
    const frenchKey = colKey('french');
    const frenchRecords = await get(frenchKey, store);
    if (frenchRecords) {
      const langKey = colKey('lang');
      const existingLang = (await get(langKey, store)) || [];
      const existingIds = new Set(existingLang.map((r) => r.id));
      const toAdd = frenchRecords
        .filter((r) => !existingIds.has(r.id))
        .map((r) => (r.lang ? r : { ...r, lang: 'fr' }));
      await set(langKey, [...existingLang, ...toAdd], store);
      await del(frenchKey, store);
    }

    // meta:frenchCards -> meta:langCards.fr
    const frenchCardsKey = 'meta:frenchCards';
    const frenchCards = await get(frenchCardsKey, store);
    if (frenchCards !== undefined) {
      const langCardsKey = 'meta:langCards';
      const existingLangCards = (await get(langCardsKey, store)) || {};
      if (!existingLangCards.fr) {
        await set(langCardsKey, { ...existingLangCards, fr: frenchCards }, store);
      }
      await del(frenchCardsKey, store);
    }
  },

  3: async (store) => {
    // Shopping gains multiple named lists. Every existing item belongs to
    // one implicit list — name it 'Shopping' (the module's own title) so it
    // shows up as a real tab instead of silently vanishing behind `undefined`.
    const shoppingKey = colKey('shopping');
    const items = await get(shoppingKey, store);
    if (items) {
      const migrated = items.map((r) => (r.list ? r : { ...r, list: 'Shopping' }));
      await set(shoppingKey, migrated, store);
    }
    const listsKey = 'meta:shoppingLists';
    const lists = await get(listsKey, store);
    if (!lists) await set(listsKey, ['Shopping'], store);
  },
};

export async function init() {
  let version = await get(SCHEMA_KEY, dbStore);
  if (version === undefined) {
    await set(SCHEMA_KEY, CURRENT_SCHEMA_VERSION, dbStore);
    await set('meta:firstBootAt', new Date().toISOString(), dbStore);
    return;
  }
  while (version < CURRENT_SCHEMA_VERSION) {
    const migrate = migrations[version + 1];
    if (migrate) await migrate(dbStore);
    version += 1;
    await set(SCHEMA_KEY, version, dbStore);
  }
  // Backfill for installs that predate the backup-staleness reminder (see
  // index.html) — without a real first-boot timestamp, start its clock now.
  if ((await get('meta:firstBootAt', dbStore)) === undefined) {
    await set('meta:firstBootAt', new Date().toISOString(), dbStore);
  }
}

export async function list(col, { from, to } = {}) {
  const records = (await get(colKey(col), dbStore)) || [];
  let result = records;
  if (from) result = result.filter((r) => r.ts >= from);
  if (to) result = result.filter((r) => r.ts <= to);
  return result.slice().sort((a, b) => a.ts.localeCompare(b.ts));
}

export async function add(col, rec) {
  const records = (await get(colKey(col), dbStore)) || [];
  const full = {
    ...rec,
    id: rec.id || crypto.randomUUID(),
    ts: rec.ts || new Date().toISOString(),
  };
  records.push(full);
  await set(colKey(col), records, dbStore);
  return full;
}

// Batched add: one array read + one write for the whole set, instead of one
// round trip per record (what a loop of add() calls would do). Records that
// already carry an id/ts (e.g. a merge-import) keep them.
export async function addMany(col, recs) {
  const records = (await get(colKey(col), dbStore)) || [];
  const added = recs.map((rec) => ({
    ...rec,
    id: rec.id || crypto.randomUUID(),
    ts: rec.ts || new Date().toISOString(),
  }));
  await set(colKey(col), [...records, ...added], dbStore);
  return added;
}

export async function update(col, id, patch) {
  const records = (await get(colKey(col), dbStore)) || [];
  const idx = records.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error(`Record ${id} not found in ${col}`);
  records[idx] = { ...records[idx], ...patch };
  await set(colKey(col), records, dbStore);
  return records[idx];
}

export async function remove(col, id) {
  const records = (await get(colKey(col), dbStore)) || [];
  await set(colKey(col), records.filter((r) => r.id !== id), dbStore);
}

// Small object of app-wide settings (water goal, FX rate, ...). Stored in
// IndexedDB (not localStorage) so it round-trips with export/import.
export async function getSettings() {
  return (await get(SETTINGS_KEY, dbStore)) || {};
}

export async function updateSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await set(SETTINGS_KEY, next, dbStore);
  return next;
}

// Generic single-value meta key (`meta:<key>`), for module state that isn't
// a collection of records and isn't part of the shared settings object
// (e.g. the chess module's Elo rating). Round-trips through dump()/restore()
// like everything else.
export async function getMeta(key, defaultValue) {
  const value = await get(`meta:${key}`, dbStore);
  return value === undefined ? defaultValue : value;
}

export async function setMeta(key, value) {
  await set(`meta:${key}`, value, dbStore);
  return value;
}

// { schemaVersion, settings, meta: { ...every meta:* key }, collections: { <col>: [...records] } }
// `meta` includes schemaVersion and settings too (redundant with the
// top-level fields) so any *other* meta key — present or future — round-trips
// generically without dump()/restore() needing to know its name.
export async function dump() {
  const allKeys = await keys(dbStore);
  const collections = {};
  const meta = {};
  for (const k of allKeys) {
    if (typeof k !== 'string') continue;
    if (k.startsWith('col:')) {
      collections[k.slice(4)] = (await get(k, dbStore)) || [];
    } else if (k.startsWith('meta:')) {
      meta[k.slice(5)] = await get(k, dbStore);
    }
  }
  return {
    schemaVersion: meta.schemaVersion,
    settings: meta.settings || {},
    meta,
    collections,
  };
}

// Replace-all restore. Callers wanting a merge should read `dump()` and
// `list()`/`add()` records themselves before calling this.
export async function restore(obj) {
  if (!obj || typeof obj !== 'object' || !obj.collections) {
    throw new Error('Invalid import file: missing collections');
  }
  for (const [col, records] of Object.entries(obj.collections)) {
    await set(colKey(col), records, dbStore);
  }
  if (obj.schemaVersion !== undefined) {
    await set(SCHEMA_KEY, obj.schemaVersion, dbStore);
  }
  if (obj.settings !== undefined) {
    await set(SETTINGS_KEY, obj.settings, dbStore);
  }
  if (obj.meta && typeof obj.meta === 'object') {
    for (const [key, value] of Object.entries(obj.meta)) {
      if (key === 'schemaVersion' || key === 'settings') continue; // handled above
      await set(`meta:${key}`, value, dbStore);
    }
  }
  // A restored backup may predate the current schema (an old export, or a
  // stale file re-imported after a migration already ran) — bring it
  // forward the same way a normal boot would.
  await init();
}
