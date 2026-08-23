// Cache-first app shell. Bump CACHE_VERSION whenever a shell file changes.
const CACHE_VERSION = 'v14';
const CACHE_NAME = `personal-app-${CACHE_VERSION}`;

const APP_SHELL = [
  './',
  './index.html',
  './settings.html',
  './report.html',
  './history.html',
  './review.html',
  './manifest.json',
  './css/app.css',
  './js/store.js',
  './js/dates.js',
  './js/registry.js',
  './js/ui.js',
  './js/timer.js',
  './js/chart.js',
  './js/chessboard.js',
  './js/pieces.js',
  './js/chorddiagram.js',
  './js/metronome.js',
  './js/vendor/idb-keyval.js',
  './js/vendor/chess.js',
  './data/puzzles.json',
  './data/lang/fr.json',
  './data/lang/en.json',
  './data/chords.json',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './modules/shopping/page.html',
  './modules/shopping/module.js',
  './modules/water/page.html',
  './modules/water/module.js',
  './modules/reading/page.html',
  './modules/reading/module.js',
  './modules/journal/page.html',
  './modules/journal/module.js',
  './modules/expenses/page.html',
  './modules/expenses/module.js',
  './modules/focus/page.html',
  './modules/focus/module.js',
  './modules/gym/page.html',
  './modules/gym/module.js',
  './modules/chess/page.html',
  './modules/chess/module.js',
  './modules/lang/page.html',
  './modules/lang/module.js',
  './modules/guitar/page.html',
  './modules/guitar/module.js',
  './modules/chores/page.html',
  './modules/chores/module.js',
  './modules/mood/module.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});
