// Thin wrapper over idb-keyval. One key per collection: `col:<moduleId>`,
// holding an array of records. Everything else in the app goes through
// list/add/update/remove/dump/restore — nothing touches idb-keyval directly.

import { createStore, get, set, keys } from './vendor/idb-keyval.js';

export const CURRENT_SCHEMA_VERSION = 1;

const SCHEMA_KEY = 'meta:schemaVersion';
const SETTINGS_KEY = 'meta:settings';
const dbStore = createStore('personal-app', 'kv');

function colKey(col) {
  return `col:${col}`;
}

// Migration hook: migrations[N] upgrades from schema version N-1 to N.
const migrations = {
  // 2: async () => { ... },
};

export async function init() {
  let version = await get(SCHEMA_KEY, dbStore);
  if (version === undefined) {
    await set(SCHEMA_KEY, CURRENT_SCHEMA_VERSION, dbStore);
    return;
  }
  while (version < CURRENT_SCHEMA_VERSION) {
    const migrate = migrations[version + 1];
    if (migrate) await migrate(dbStore);
    version += 1;
    await set(SCHEMA_KEY, version, dbStore);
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

// { schemaVersion, settings, collections: { <col>: [...records] } }
export async function dump() {
  const allKeys = await keys(dbStore);
  const collections = {};
  for (const k of allKeys) {
    if (typeof k === 'string' && k.startsWith('col:')) {
      collections[k.slice(4)] = (await get(k, dbStore)) || [];
    }
  }
  const schemaVersion = await get(SCHEMA_KEY, dbStore);
  const settings = await getSettings();
  return { schemaVersion, settings, collections };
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
}
