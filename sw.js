const HOME = self.registration.scope;
const INDEX = new URL('./index.html', HOME).href;
const PREFIX = `pdf-attachments-${HOME}-`;
const CACHE = `${PREFIX}v1.5.3`;
const ASSETS = [
  './', './index.html', './style.css', './app.js', './install.js', './i18n.js', './extract.js', './zip.js', './manifest.webmanifest',
  './compat.js', './vendor/pdfjs/pdf.mjs', './vendor/pdfjs/pdf.worker.mjs',
  './icons/unpack.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
].map(path => new URL(path, HOME).href);

function download(cache, urls) {
  return cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })));
}

async function checkOffline() {
  // A registration can survive eviction of some or all of its cached files.
  const cache = await caches.open(CACHE);
  const stored = new Set((await cache.keys()).map(request => request.url));
  const missing = ASSETS.filter(url => !stored.has(url));
  if (missing.length) await download(cache, missing);
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => download(cache, ASSETS)));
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
self.addEventListener('message', event => {
  const [reply] = event.ports;
  if (event.data !== 'check-offline' || !reply) return;
  event.waitUntil(checkOffline().then(() => reply.postMessage(true), () => reply.postMessage(false)));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  // Bookmarks and launchers can add a query string to the app URL.
  if (event.request.mode === 'navigate') url.search = '';
  url.hash = '';
  if (event.request.method !== 'GET' || !ASSETS.includes(url.href)) return;
  event.respondWith((async () => {
    try {
      const cache = await caches.open(CACHE);
      const match = href => cache.match(href, { ignoreVary: true });
      let response = await match(url.href);
      // Either cached copy can boot the app if the other one was evicted.
      if (!response && (url.href === HOME || url.href === INDEX)) {
        response = await match(url.href === HOME ? INDEX : HOME);
      }
      if (response) return response;
    } catch { /* Storage restrictions should still allow an online launch. */ }
    return fetch(event.request);
  })());
});
