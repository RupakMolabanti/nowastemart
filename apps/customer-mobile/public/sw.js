/* Minimal service worker for iOS/Android Add to Home Screen.
 * HTML is network-first so deploys are not stuck behind an old shell.
 * Hashed static assets may be cached; bump CACHE on breaking SW changes.
 */
const CACHE = 'inficart-pwa-v5';
const PRECACHE = [
  '/app/manifest.json',
  '/app/icon-192.png',
  '/app/icon-512.png',
  '/app/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function isHtmlRequest(req, url) {
  if (req.mode === 'navigate') return true;
  if (url.pathname === '/app' || url.pathname === '/app/' || url.pathname.endsWith('/index.html')) return true;
  const accept = req.headers.get('accept') || '';
  return accept.includes('text/html');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith('/app/')) return;

  // Always take network for the service worker script itself
  if (url.pathname.endsWith('/sw.js')) {
    event.respondWith(fetch(req));
    return;
  }

  // Network-first for app shell / HTML so updates show up after deploy
  if (isHtmlRequest(req, url)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/app/index.html')))
    );
    return;
  }

  // Static assets: cache-first, then network (hashed bundles are immutable)
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});