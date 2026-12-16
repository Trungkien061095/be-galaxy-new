// Bé Galaxy Service Worker
// Network-first: ưu tiên nội dung mới; offline thì dùng bản cache.
const CACHE = 'be-galaxy-20261216c';
const CORE_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE_FILES.map(async file => {
      try {
        const response = await fetch(file, { cache: 'reload' });
        if (response.ok) await cache.put(file, response);
      } catch (_) { /* Cho phép cài đặt cả khi một icon chưa tải được */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('be-galaxy-') && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    try {
      const networkResponse = await Promise.race([
        fetch(request, { cache: 'no-store' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Network timeout')), 4000))
      ]);
      if (networkResponse && networkResponse.ok) {
        cache.put(request, networkResponse.clone()).catch(() => {});
      }
      return networkResponse;
    } catch (_) {
      if (cached) return cached;
      // Chỉ điều hướng trang mới được fallback về index.html; không trả HTML thay cho ảnh/script.
      if (request.mode === 'navigate') {
        return (await cache.match('./index.html')) || Response.error();
      }
      return Response.error();
    }
  })());
});
