// Optional end-to-end checks. Each engine gets a temporary, persistent profile.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { chromium, webkit } = require('playwright');

const root = path.join(__dirname, '..');
const scope = '/pdf-unpack/';
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};

async function download(page, selector, filename) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  assert.equal(file.suggestedFilename(), filename);
  return fs.readFile(await file.path());
}

for (const engine of [chromium, webkit]) {
  test(`${engine.name()} offline launch, extraction and cache recovery`, async t => {
    const { fixture } = await import('./check.mjs');
    let online = true;
    const server = http.createServer(async (req, res) => {
      if (!online) return req.socket.destroy();
      const { pathname } = new URL(req.url, 'http://localhost');
      const file = pathname.slice(scope.length) || 'index.html';
      const type = types[path.extname(file)];
      if (req.method !== 'GET' || !pathname.startsWith(scope) || !type || file.includes('..')) {
        return res.writeHead(404).end();
      }
      try {
        const bytes = await fs.readFile(path.join(root, file));
        // Only the service worker cache should survive a browser restart.
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(bytes);
      } catch {
        res.writeHead(404).end();
      }
    });
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'pdf-unpack-'));
    let context;
    t.after(async () => {
      await context?.close();
      server.close();
      await fs.rm(profile, { recursive: true, force: true });
    });
    await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve));
    const home = `http://127.0.0.1:${server.address().port}${scope}`;
    async function launch() {
      context = await engine.launchPersistentContext(profile, {
        locale: 'en-US', acceptDownloads: true, isMobile: true, hasTouch: true, viewport: { width: 375, height: 667 },
      });
      context.setDefaultTimeout(15000);
      return context.newPage();
    }
    const ready = '#availability svg:not([hidden])';
    const failed = '#offline[data-i18n*="offlineFailed"]';
    let page = await launch();
    await page.goto(home);
    await page.waitForSelector(ready);
    const [cacheName] = await page.evaluate(() => caches.keys());
    assert.ok(cacheName.includes(home));
    const cachedFiles = () => page.evaluate(async name => {
      const cache = await caches.open(name);
      return (await cache.keys()).map(request => request.url).sort();
    }, cacheName);
    const installed = await cachedFiles();
    assert.ok(installed.includes(home) && installed.includes(home + 'vendor/pdfjs/pdf.mjs'));
    await context.close();

    online = false;
    page = await launch();
    await page.goto(home + '?launch=offline#local');
    await page.waitForSelector(ready);
    await page.setInputFiles('#pdf', { name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(fixture()) });
    await page.waitForSelector('#archive[href]');
    const binary = await download(page, '.attachment:nth-child(3) .download', 'данные.bin');
    assert.deepEqual(binary, Buffer.from([0, 255, 1, 128, 10]));
    const zip = await download(page, '#archive', 'sample.zip');
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt16LE(zip.length - 12), 3);
    assert.deepEqual(await cachedFiles(), installed);

    // A surviving registration alone must never trigger "Ready offline".
    await page.evaluate(async name => {
      const cache = await caches.open(name);
      await cache.delete('./vendor/pdfjs/pdf.mjs');
      await cache.delete('./');
    }, cacheName);
    await page.goto(home);
    await page.waitForSelector(failed);
    assert.equal(await page.isVisible(ready), false);
    online = true;
    await page.reload();
    await page.waitForSelector(ready);
    assert.deepEqual(await cachedFiles(), installed);
    assert.ok(await page.evaluate(name => caches.delete(name), cacheName));
    await page.reload();
    await page.waitForSelector(ready);
    assert.deepEqual(await cachedFiles(), installed);

    online = false;
    await page.goto(home + 'index.html?relaunch=1');
    await page.waitForSelector(ready);
    await page.setInputFiles('#pdf', path.join(__dirname, 'locked.pdf'));
    await page.fill('#password', 'test');
    await page.click('#password-dialog button[value="open"]');
    const unlocked = await download(page, '.download', 'readme.txt');
    assert.equal(unlocked.toString(), 'Unlocked!\n');
  });
}
