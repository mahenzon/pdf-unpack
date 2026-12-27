const HOME = self.registration.scope;
const INDEX = new URL('./index.html', HOME).href;
const PREFIX = `pdf-attachments-${HOME}-`;
const CACHE = `${PREFIX}v1.7.1`;
// tools/prepare-pdfjs.py fingerprints both modules, including the bundled compatibility code.
const ENGINE_CACHE = `${PREFIX}pdfjs-f036527330c2df24`;
const absolute = path => new URL(path, HOME).href;
const ENGINE = ['./vendor/pdfjs/pdf.mjs', './vendor/pdfjs/pdf.worker.mjs'].map(absolute);
const ASSETS = [
  './', './index.html', './style.css', './app.js', './install.js', './i18n.js', './extract.js', './zip.js', './manifest.webmanifest',
  './compat.js', './images.js', './icons/unpack.svg',
  './icons/favicon-32.png', './icons/favicon.svg', './icons/apple-touch-icon.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
].map(absolute);

async function populate(name, urls, refresh = false) {
  const cache = await caches.open(name);
  if (!refresh) {
    // A registration can survive eviction of some or all of its cached files.
    const stored = new Set((await cache.keys()).map(request => request.url));
    urls = urls.filter(url => !stored.has(url));
  }
  // Revalidate HTTP cache entries, including files just loaded by the page.
  if (urls.length) await cache.addAll(urls.map(url => new Request(url, { cache: 'no-cache' })));
}

function checkOffline(installing = false) {
  // An app update can reuse the same engine while the previous window is still open.
  return Promise.all([populate(CACHE, ASSETS, installing), populate(ENGINE_CACHE, ENGINE)]);
}

self.addEventListener('install', event => {
  event.waitUntil(checkOffline(true));
  // Updates activate after existing windows close, so an open PDF is never interrupted.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE && name !== ENGINE_CACHE) await caches.delete(name);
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
  const engine = ENGINE.includes(url.href);
  if (event.request.method !== 'GET' || (!engine && !ASSETS.includes(url.href))) return;
  event.respondWith((async () => {
    try {
      const cache = await caches.open(engine ? ENGINE_CACHE : CACHE);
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
