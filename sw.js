// Bé Galaxy service worker: mở app là dùng ngay bản đã lưu (nhanh, không chờ mạng),
// đồng thời tải bản mới ở nền; lần mở kế tiếp (hoặc khi bé về màn hình chính) sẽ tự dùng bản mới.
const CACHE = 'be-galaxy-20270102a';
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).then(r => r.ok && c.put(f, r)).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function notifyUpdated() {
  const all = await self.clients.matchAll({ includeUncontrolled: true });
  all.forEach(c => c.postMessage({ type: 'updated' }));
}

async function refresh(req, cache, cached) {
  const res = await Promise.race([
    fetch(req, { cache: 'no-store' }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 8000))
  ]);
  if (res && res.ok) {
    let changed = !cached;
    if (cached) {
      try {
        const [a, b] = await Promise.all([cached.clone().text(), res.clone().text()]);
        changed = a !== b;
      } catch (e) { changed = false; }
    }
    await cache.put(req, res.clone());
    if (changed && cached) { await new Promise(r => setTimeout(r, 2500)); notifyUpdated(); }
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true }) ||
                   (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    if (cached) {
      e.waitUntil(refresh(req, cache, cached.clone()).catch(() => {}));   // cập nhật ở nền
      return cached;                                              // trả về ngay
    }
    try { return await refresh(req, cache, null); }
    catch (err) { return Response.error(); }
  })());
});
