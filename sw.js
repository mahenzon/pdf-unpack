const PREFIX = `pdf-attachments-${self.registration.scope}-`;
const CACHE = `${PREFIX}v1.4.0`;
const ASSETS = [
  './', './index.html', './style.css', './app.js', './install.js', './i18n.js', './extract.js', './zip.js', './manifest.webmanifest',
  './compat.js', './pdf-worker.js',
  './vendor/pdfjs/pdf.mjs', './vendor/pdfjs/pdf.worker.mjs',
  './icons/unpack.svg', './vendor/tabler/icons.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })))));
  // Updates activate after existing windows close, so an open PDF is never interrupted.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Bookmarks and launchers can add a query string to the app URL.
    const response = await cache.match(event.request, { ignoreSearch: event.request.mode === 'navigate' });
    return response || fetch(event.request);
  })());
});
