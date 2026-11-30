/**
 * Service Worker - PWA cho Tối Ưu Xếp Phôi Thép Hình (xepphoi.cloud)
 * Chỉ cache trang chủ xếp phôi thuần trình duyệt và tự động xóa toàn bộ cache WMS cũ
 */
const CACHE_NAME = 'toiuu-phoi-pwa-v42';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/toi-uu-engine.js',
  '/js/workshopExport.js',
  '/js/index/state.js',
  '/js/index/smart-input.js',
  '/js/index/profile-memory.js',
  '/js/index/nesting-ui.js',
  '/js/index/export-import.js',
  '/js/index/igs-fusion-loader.js',
  '/js/index/init.js',
  '/css/index.css',
  '/css/print-a4.css',
  '/logo_an_binh.jpg',
  '/manifest.json'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (
    req.mode === 'navigate' ||
    req.destination === 'document' ||
    url.pathname.startsWith('/css/') ||
    url.pathname.startsWith('/js/') ||
    url.pathname === '/toi-uu-engine.js'
  ) {
    event.respondWith(
      fetch(req).then(networkRes => {
        if (networkRes && networkRes.status === 200) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        }
        return networkRes;
      }).catch(() => caches.match(req).then(m => m || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req).then(networkRes => {
        if (networkRes && networkRes.status === 200) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        }
        return networkRes;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
