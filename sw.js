// Offline cache for the web (PWA) build. build.js stamps VERSION into the www/ copy.
const VERSION = 'dev';
const CACHE = 'quiz-' + VERSION;
const SHELL = [
  './', 'index.html','manifest.webmanifest',
  'css/styles.css',
  'js/quizzes.data.js', 'js/results.js', 'js/stats.js', 'js/app.js',
  'fonts/comfortaa-cyrillic.woff2', 'fonts/comfortaa-latin.woff2',
  'fonts/rubik-cyrillic.woff2', 'fonts/rubik-latin.woff2',
  'fonts/sourcecodepro-cyrillic.woff2', 'fonts/sourcecodepro-latin.woff2',
  'icons/icon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (fresh quizzes when online), cache fallback (offline).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
