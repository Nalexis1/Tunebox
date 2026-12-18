// Tunebox service worker: keeps the app itself available offline.
// Your music lives in the browser's database, not in this cache.
const CACHE = 'tunebox-v7';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (so updates show up), but fall back to the saved copy after 3 seconds
// so the app still opens fast on a weak connection. The fresh copy is saved for next time.
self.addEventListener('fetch', e => {
  const req = e.request;
  const host = new URL(req.url).hostname;
  // The heading font: keep a copy so the look survives offline.
  if (req.method === 'GET' && (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com')) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(m => m || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const fromCache = () => caches.match(req, { ignoreSearch: true }).then(m => m || caches.match('./index.html'));
  const net = fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  });
  e.respondWith(new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => fromCache().then(m => m && finish(m)), 3000);
    net.then(r => { clearTimeout(timer); finish(r); })
       .catch(() => { clearTimeout(timer); fromCache().then(m => finish(m || Response.error())); });
  }));
});
