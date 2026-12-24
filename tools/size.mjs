// Measure the service worker's own file lists without starting a browser or server.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const scope = new URL('../', import.meta.url).href;
const worker = readFileSync(new URL('sw.js', scope), 'utf8');
const urls = runInNewContext(worker + '\n[...ASSETS, ...ENGINE]', {
  URL, self: { registration: { scope }, addEventListener() {} },
});

const rows = {};
let raw = 0, gzip = 0;
for (const url of urls) {
  // Both launch URLs have their own cached response.
  const file = url.slice(scope.length) || './';
  const bytes = readFileSync(new URL(file === './' ? 'index.html' : file, scope));
  const compressed = file.endsWith('.png') ? bytes.length : gzipSync(bytes).length;
  rows[file] = { raw: bytes.length, gzip: compressed };
  raw += bytes.length;
  gzip += compressed;
}
rows['Offline assets'] = { raw, gzip };
console.table(rows);
