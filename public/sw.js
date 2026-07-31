// Bharat B2B Hub — Service Worker v2.0
const CACHE_NAME = 'bharat-b2b-v2';
const STATIC_ASSETS = [
  '/', '/index.html', '/ai.js',
  '/js/b2b-chat.js', '/js/b2b-advanced-features.js', '/js/b2b-shipment.js',
  '/js/b2b-vision.js', '/js/b2b-image-search.js', '/js/b2b-map.js',
  '/js/b2b-export.js', '/js/b2b-currency.js', '/js/b2b-report.js',
  '/js/b2b-notifications.js', '/js/b2b-nearby.js', '/js/b2b-analytics.js',
  '/manifest.json', '/icon-192.svg'
];

// Install — cache static assets
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(STATIC_ASSETS)).catch(() => {}));
  self.skipWaiting();
});

// Activate — clean old caches
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

// Fetch — cache-first for static, network-only for API
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Never cache API calls
  if (url.pathname.startsWith('/api/')) return;
  // Never cache third-party CDN (let browser handle)
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) {
        // Return cached, update in background
        fetch(e.request).then(resp => {
          if (resp.ok) {
            caches.open(CACHE_NAME).then(c => c.put(e.request, resp));
          }
        }).catch(() => {});
        return cached;
      }
      return fetch(e.request).then(resp => {
        if (resp.ok && e.request.method === 'GET') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
        }
        return resp;
      });
    }).catch(() => {
      // Offline fallback — serve index.html for navigation requests
      if (e.request.mode === 'navigate') {
        return caches.match('/index.html');
      }
      return new Response('Offline', { status: 503 });
    })
  );
});
