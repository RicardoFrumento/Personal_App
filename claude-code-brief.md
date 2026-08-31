# Project brief — personal offline PWA

Build a personal, offline-first web app that I install on my iPhone Home Screen from GitHub Pages. All data lives on the device and never leaves it. There is no server, no account, no sync, no analytics.

Read this whole brief before writing code. Follow the work order at the bottom.

---

## Hard constraints

- **No build step.** No bundler, no npm scripts, no transpiling. Plain ES modules loaded directly by the browser via `<script type="module">`.
- **No frameworks.** Vanilla JS and CSS.
- **One dependency: `idb-keyval`**, vendored as a local file in `js/vendor/`. Do not load it from a CDN — the app must work on first load with no network.
- **Relative paths everywhere.** The site is served from a subpath (`https://<user>.github.io/<repo>/`), so absolute paths like `/js/store.js` will break. Use `./js/store.js`. Same for the manifest, the service worker registration, and its scope.
- **Offline after first load.** Every screen must work with the network off.
- **English UI.**
- **iPhone Safari, standalone mode.** One-handed use: primary actions anchored near the bottom, minimum 44px tap targets, no hover-dependent affordances.

## Style

Dark theme, system font stack, one accent colour, generous spacing. No hamburger menu — the home screen *is* the navigation, and every module page has a back-to-home control in a consistent position. Keep it plain and fast; this is a tool, not a showcase.

---

## Repo layout

```
index.html              home / launcher
report.html
settings.html
manifest.json
sw.js
icons/                  180, 192, 512 png
css/app.css
js/
  store.js              IndexedDB wrapper
  registry.js           the module list
  timer.js              shared timestamp-based timer
  dates.js              UTC storage, local rendering
  ui.js                 shared components
  vendor/idb-keyval.js
modules/<id>/
  page.html
  module.js
```

## Module contract

Every module exports one descriptor. `registry.js` imports them all; nothing else knows what modules exist.

```js
export default {
  id: 'gym',
  title: 'Gym',
  icon: '🏋️',
  path: './modules/gym/page.html',
  async today() { },              // short string for the home tile, or null
  async report(from, to) { },     // markdown section string, or '' if no data
  async highlights(from, to) { }  // optional: array of { value, label, detail? }
                                   // for a review.html screen; omit entirely
                                   // if the module has nothing worth a screen
}
```

`highlights()` is optional — only add it if review.html should get a dedicated screen for this module. review.html's generic loop already skips any module without one.

Adding a module later must mean writing one folder and one registry line — nothing else changes.

A module can also export a `history(from, to)` function returning `{ chart?, rows }` for a detail view (see `mood` and `history.html`) — this is separate from `report()`/`highlights()` and not every module needs it.

## Storage

- `idb-keyval`, one key per collection: `col:<moduleId>`, holding an array of records.
- Every record: `{ id: crypto.randomUUID(), ts: <ISO 8601 UTC string>, ...fields }`
- Timestamps are always stored UTC and always rendered in local time. `dates.js` owns every conversion and every day-boundary calculation — no date maths anywhere else.
- `store.js` API: `list(col, {from, to})`, `add(col, rec)`, `update(col, id, patch)`, `remove(col, id)`, `dump()`, `restore(obj)`.
- Store `schemaVersion` at key `meta:schemaVersion`, with a migration hook that runs on boot.

## Persistence — do not skip

On boot in `index.html`:

```js
if (navigator.storage?.persisted) {
  let ok = await navigator.storage.persisted();
  if (!ok && navigator.storage.persist) ok = await navigator.storage.persist();
  if (!ok) showBanner('Add this app to your Home Screen to protect your data.');
}
```

Settings page shows current persisted state and `navigator.storage.estimate()` usage.

## Export / import — build this before any module

- **Export:** one JSON file containing every collection plus `schemaVersion`. Trigger a download *and* offer `navigator.share()` where available.
- **Import:** file picker, validate `schemaVersion`, then either replace-all or merge, behind an explicit confirmation.
- Both live on the settings page. Test the round trip before building anything else — this is the only thing standing between me and total data loss.

## Service worker

Cache-first for the app shell. Versioned cache name (`CACHE_VERSION` constant at the top of `sw.js`), `skipWaiting()` and `clients.claim()`, delete old caches on activate. Register with a relative scope.

## Shared timer (`timer.js`)

Used by both the focus timer and the gym rest timer.

- Store `startedAt` and `duration`; compute remaining time from `Date.now()` on every render. **Never count `setInterval` ticks** — iOS suspends JS when the screen locks or the app is backgrounded.
- Recompute on `visibilitychange`.
- Request a Screen Wake Lock while running; release on stop.
- Alert sound via an `<audio>` element unlocked by the user gesture that started the timer.
- A backgrounded timer will not reliably alert on iOS. Show the correct remaining time on return rather than pretending otherwise.

---

## Modules to build now (7)

**water** — quick-add buttons (200 / 350 / 500 ml) plus custom. Daily total against a goal set in settings. Streak of goal-met days. `today()` → `1.4 / 2.5 L`.

**journal** — dated entries, optional title, plain multi-line text, tags, full-text search across entries. `today()` → whether I've written today.

**shopping** — items with checked state, optional quantity and category. "Clear checked" button. Persists across days; no daily reset. `today()` → `6 items · 2 done`.

**focus** — presets (25/5, 50/10) plus custom. Logs each completed session with an optional tag. Uses `timer.js`. `today()` → `3 sessions · 1h15`.

**gym** — the largest module. Use hash sub-views inside one page: `#library`, `#templates`, `#session`, `#history`.
- Library: exercises `{id, name, muscleGroup, notes}`.
- Templates: named ordered lists of exercises with target sets.
- Session: start from a template or empty; log each set `{ts, sessionId, exerciseId, weight, unit, reps}`; completing a set auto-starts the rest timer; show the same exercise's last session inline while logging.
- History: past sessions, per-exercise personal records, volume over time.
- Everything derives from the flat sets array — do not maintain denormalised totals.

**expenses** — records `{amount, currency: 'BRL' | 'USD', category, note, ts}`. Never convert on write. Show BRL and USD as two separate ledgers with their own totals. A combined total appears only if I've entered a manual rate in settings, and must be labelled approximate. Monthly view with category breakdown.

**reading** — books `{title, author, status: 'want' | 'reading' | 'done', pages, currentPage, rating, startedAt, finishedAt, notes}`. `today()` → current book and percent progress.

## Modules to register as stubs (3)

Define the descriptor and the collection key, register them, render a "Not built yet" page, and return `''` from `report()`. Do not implement them.

- **hours** — project hours log (will later consume focus sessions with a project tag)
- **bills** — recurring bills (expenses plus a repeat rule)
- **chess** — chess study log (openings reviewed, games annotated)

---

## Report page

- Date range presets: today, last 7 days, last 30 days, this month, custom.
- Loops over the registry calling `report(from, to)`, concatenates the markdown, skips empty sections.
- Three actions: Share (via `navigator.share` with the text), Copy, Download `.md`.

---

## Explicitly out of scope

- No calendar sync of any kind.
- No FX API call. Manual rate only.
- No accounts, no cloud, no sync, no analytics, no third-party scripts.
- No `localStorage` for module data (IndexedDB only; `localStorage` is fine for trivial UI state like last-opened tab).

## Work order

1. Shell: `index.html`, `manifest.json`, `sw.js`, icons, `store.js`, `dates.js`, settings page, export/import, persist check. **Stop here and let me verify the install on my iPhone before continuing.**
2. shopping, water, reading
3. journal, expenses
4. `timer.js`, then focus, then gym
5. report.html
6. the three stubs

## Ask me before

Adding any dependency, making any network call, changing the shape of a stored record, or introducing a build step.
