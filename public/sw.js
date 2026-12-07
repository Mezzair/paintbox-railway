/* Paintbox Railway service worker. Hand-written, no build step.
 *
 * Vite emits hashed asset names, so there is no precache manifest. Instead:
 *  - install: cache the shell (index, manifest, icons) and every same-origin
 *    script/stylesheet/icon that index.html references;
 *  - navigations: network-first, falling back to the cached index;
 *  - other same-origin GETs: cache-first, caching new responses as they arrive.
 * All URLs resolve against the service worker's own location, so the build
 * works when hosted from any subpath.
 *
 * Bump VERSION to drop every older cache on the next activation.
 */
const VERSION = 'v3';
// Lookups use ignoreVary: some hosts (including vite preview) send `Vary: Origin`,
// and Vite's crossorigin script/style tags send an Origin header the precache fetch lacked.
const PREFIX = 'inkways-';
const CACHE = `${PREFIX}${VERSION}`;

const scopeUrl = (path) => new URL(path, self.registration.scope).href;
const INDEX = () => scopeUrl('./');

const SHELL = [
  './',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

const sameOrigin = (url) => new URL(url).origin === self.location.origin;

async function precache() {
  const cache = await caches.open(CACHE);
  const indexUrl = INDEX();
  const res = await fetch(indexUrl, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`index fetch failed: ${res.status}`);
  const html = await res.clone().text();
  await cache.put(indexUrl, res);

  // Hashed entry assets referenced from the built index.html.
  const refs = [...html.matchAll(/\b(?:src|href)="([^"#?]+)[^"]*"/g)]
    .map((m) => new URL(m[1], indexUrl).href)
    .filter((u) => sameOrigin(u) && u !== indexUrl);
  const shell = SHELL.slice(1).map(scopeUrl);
  const urls = [...new Set([...shell, ...refs])];
  await Promise.all(
    urls.map(async (u) => {
      try {
        const r = await fetch(u, { cache: 'no-cache' });
        if (r.ok) await cache.put(u, r);
      } catch {
        /* optional asset; runtime caching will retry */
      }
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

// The page can send URLs it already loaded (e.g. lazily imported chunks
// fetched before this worker took control) so they are available offline.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'cache-urls' || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const u of data.urls) {
        if (typeof u !== 'string' || !sameOrigin(u) || !u.startsWith(self.registration.scope)) continue;
        if (await cache.match(u, { ignoreVary: true })) continue;
        try {
          const r = await fetch(u);
          if (r.ok) await cache.put(u, r);
        } catch {
          /* ignore */
        }
      }
    })(),
  );
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    const type = res.headers.get('Content-Type') || '';
    if (res.ok && !res.redirected && type.includes('text/html')) await cache.put(INDEX(), res.clone());
    return res;
  } catch {
    return (
      (await cache.match(INDEX(), { ignoreVary: true })) ||
      (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ||
      new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') await cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
  } else {
    event.respondWith(cacheFirst(request));
  }
});
