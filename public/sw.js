/* Battleship service worker (Sprint F).
 * Cache-first for same-origin static assets; network-first navigations with
 * cached-index fallback offline. Versioned cache name — bump on release so a
 * bad cache cannot strand users (a byte-changed SW unregisters old caches). */
const CACHE_NAME = 'battleship-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(['./', './index.html', './manifest.webmanifest']);
        // Precache the hashed build assets referenced by index.html so a
        // first-visit offline reload has its JS/CSS available.
        try {
          const res = await fetch('./index.html', { cache: 'reload' });
          const html = await res.text();
          const urls = new Set();
          const re = /(?:src|href)="([^"]+)"/g;
          let match;
          while ((match = re.exec(html)) !== null) {
            const u = match[1];
            if (u && !u.startsWith('http') && !u.startsWith('data:')) {
              urls.add(new URL(u, self.location.href).href);
            }
          }
          if (urls.size) await cache.addAll([...urls]);
        } catch {
          /* asset precache is best-effort */
        }
      } catch {
        /* install cache failures are non-fatal */
      }
      await self.skipWaiting().catch(() => undefined);
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: network-first, cached index fallback (offline shell).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = (await cache.match('./index.html')) || (await cache.match('/index.html'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Static assets: cache-first, then network and cache the result.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
    )
  );
});
