// Keeps the notebook opening without a connection. Always asks for the newest files when online.
const C = 'gta6-ac91528942', FILES = ['./', 'app.js', 'data.js', 'mapnames.js', 'local.js', 'reader.js', 'manifest.webmanifest', 'fonts/righteous.woff2', 'fonts/figtree.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter(k => k.startsWith('gta6-') && k !== C || k.startsWith('ocr-') && k !== 'ocr-8').map(k => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // the text reader is big and never changes under this name, so fetch it once
  if (e.request.url.startsWith(self.registration.scope + 'ocr/')) return e.respondWith(caches.open('ocr-8').then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
