/* AmaЯEduDesk Science Hub — Ultra-Fast Offline-First Service Worker (v13) */
const CACHE_SHELL = 'amaredu-shell-v26';
const CACHE_DIAGRAMS = 'amaredu-diagrams-v3';
const CACHE_CDN = 'amaredu-cdn-v3';
const CACHE_BANKS = 'amaredu-banks-v1';
const CACHE_LABS = 'amaredu-labs-v14';

// Keep initial install ultra-light (daily-bank.json is lazy-cached on first Daily Challenge open)
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_SHELL)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([CACHE_SHELL, CACHE_DIAGRAMS, CACHE_CDN, CACHE_BANKS, CACHE_LABS]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. Google Apps Script CMS: Network-First with cache fallback (never breaks offline)
  if (url.hostname === 'script.google.com' || url.hostname === 'script.googleusercontent.com') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_SHELL).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 2. External CDN Libraries & Fonts (Tailwind, Lucide, Google Fonts): Cache-First (0ms!)
  if (
    url.hostname === 'cdn.tailwindcss.com' ||
    url.hostname === 'unpkg.com' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === 'cdn.jsdelivr.net'
  ) {
    event.respondWith(
      caches.open(CACHE_CDN).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
        })
      )
    );
    return;
  }

  // 3. Lazy-loaded Daily Challenge MCQ Bank (daily-bank.json): On-Demand Stale-While-Revalidate
  if (url.origin === self.location.origin && url.pathname.endsWith('/daily-bank.json')) {
    event.respondWith(
      caches.open(CACHE_BANKS).then((cache) =>
        cache.match(req, { ignoreSearch: true }).then((cached) => {
          const netFetch = fetch(req).then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => cached);
          return cached || netFetch;
        })
      )
    );
    return;
  }

  // 3b. Lazy-loaded Virtual Science Lab (/labs/*.html): On-Demand Stale-While-Revalidate (ignore ?lang=&theme=)
  if (url.origin === self.location.origin && url.pathname.indexOf('/labs/') !== -1) {
    const cleanKey = new Request(url.origin + url.pathname);
    event.respondWith(
      caches.open(CACHE_LABS).then((cache) =>
        cache.match(cleanKey).then((cached) => {
          const netFetch = fetch(req).then((res) => {
            if (res && res.ok) {
              cache.put(cleanKey, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => cached);
          return cached || netFetch;
        })
      )
    );
    return;
  }

  // 4. Same-origin Diagrams (/diagrams/*.html): Stale-While-Revalidate (Ignore ?lang= query so 1 cache entry serves both pa & en instantly!)
  if (url.origin === self.location.origin && url.pathname.indexOf('/diagrams/') !== -1) {
    const cleanKey = new Request(url.origin + url.pathname);
    event.respondWith(
      caches.open(CACHE_DIAGRAMS).then((cache) =>
        cache.match(cleanKey).then((cached) => {
          const netFetch = fetch(req).then((res) => {
            if (res && res.ok) {
              cache.put(cleanKey, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => cached);
          return cached || netFetch;
        })
      )
    );
    return;
  }

  // 5. Same-origin App Shell (index.html, quiz.html, assets): Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_SHELL).then((cache) =>
        cache.match(req, { ignoreSearch: true }).then((cached) => {
          const netFetch = fetch(req).then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => cached);
          return cached || netFetch;
        })
      )
    );
  }
});
