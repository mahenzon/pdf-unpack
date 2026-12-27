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

async function checkMobileHome(page) {
  const original = page.viewportSize();
  // The installed app can have a 912px layout with only the first 856px visible.
  const screens = [[412, 912, 56], [412, 856], [390, 664], [320, 520], [568, 320], [480, 270]];
  for (const language of ['ru', 'en']) {
    await page.selectOption('#language', language, { force: true });
    for (const [width, height, obscured = 0] of screens) {
      await page.setViewportSize({ width, height });
      // Measure before any tap or focus can scroll a control into view.
      const { scroll, gap, buttonHeight } = await page.evaluate(() => {
        const root = document.scrollingElement;
        const button = document.querySelector('#choose').getBoundingClientRect();
        return {
          scroll: root.scrollHeight - root.clientHeight,
          gap: visualViewport.height - button.bottom,
          buttonHeight: button.height,
        };
      });
      const size = `${language} ${width}×${height}`;
      assert.equal(scroll, 0, `Home should fit without scrolling at ${size}`);
      assert.ok(buttonHeight >= 44 && gap >= obscured, `Show the entire Choose PDF button at ${size}`);
    }
  }
  await page.setViewportSize(original);
}

for (const engine of [chromium, webkit]) {
  test(`${engine.name()} offline launch, extraction and cache recovery`, async t => {
    const { fixture, imageFixture } = await import('./check.mjs');
    let online = true;
    let update = false;
    const engineRequests = [];
    const server = http.createServer(async (req, res) => {
      if (!online) return req.socket.destroy();
      const { pathname } = new URL(req.url, 'http://localhost');
      const file = pathname.slice(scope.length) || 'index.html';
      const type = types[path.extname(file)];
      if (req.method !== 'GET' || !pathname.startsWith(scope) || !type || file.includes('..')) {
        return res.writeHead(404).end();
      }
      try {
        if (file.startsWith('vendor/pdfjs/')) engineRequests.push(file);
        let bytes = await fs.readFile(path.join(root, file));
        if (update && file === 'sw.js') bytes = bytes.toString().replace(/v\d+\.\d+\.\d+/, 'vNext');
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
    await checkMobileHome(page);
    const install = page.getByRole('button', { name: 'Install app' });
    assert.ok(await install.locator('svg').isVisible(), 'The install icon must be visible without opening the menu');
    const icon = await install.boundingBox();
    const more = await page.locator('#more').boundingBox();
    assert.ok(icon && more && icon.x + icon.width <= more.x && icon.y === more.y,
      'Show Install app to the left of More options in the mobile browser');
    await page.tap('#more');
    const options = page.locator('#options-dialog');
    for (const selector of ['#language', 'summary', '#share-app']) {
      assert.ok(await options.locator(selector).isVisible(), `Show ${selector} in More options`);
    }
    assert.equal(await options.locator('#install').count(), 0, 'Keep installation in the header only');
    await options.getByRole('button', { name: 'Close' }).tap();
    assert.ok(!await options.isVisible());
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    assert.ok(!await page.isVisible('#install') && await page.isVisible('#more'));
    const cacheNames = await page.evaluate(() => caches.keys());
    assert.equal(cacheNames.length, 2);
    assert.ok(cacheNames.every(name => name.includes(home)));
    const cachedFiles = () => page.evaluate(async names => {
      const urls = [];
      for (const name of names) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) urls.push(request.url);
      }
      return urls.sort();
    }, cacheNames);
    const installed = await cachedFiles();
    assert.ok(installed.includes(home) && installed.includes(home + 'vendor/pdfjs/pdf.mjs'));
    assert.deepEqual(engineRequests.sort(), ['vendor/pdfjs/pdf.mjs', 'vendor/pdfjs/pdf.worker.mjs']);
    engineRequests.length = 0;
    await context.close();

    online = false;
    page = await launch();
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await page.goto(home + '?launch=offline#local');
    await page.waitForSelector(ready);
    await checkMobileHome(page);
    assert.ok(!await page.isVisible('#install') && await page.isVisible('#more'), 'Hide Install app on standalone launch');
    let openings = 0;
    page.on('filechooser', () => openings++);
    const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
    const option = page.getByRole('checkbox', { name: 'Include page images', exact: true });
    const optionText = page.getByText('Include page images', { exact: true });
    await page.tap('.illustration');
    await page.tap('#intro h1');
    for (const control of [choose, option]) {
      const { x, y, width, height } = await control.boundingBox();
      const cx = x + width / 2, cy = y + height / 2;
      for (const [left, top] of [[x - 2, cy], [x + width + 2, cy], [cx, y - 2], [cx, y + height + 2]]) {
        await page.touchscreen.tap(left, top);
        assert.ok(!await option.isChecked(), 'Tapping outside the controls must not toggle images');
        assert.equal(openings, 0, 'Tapping outside the controls must not open the file chooser');
      }
    }
    await option.tap();
    assert.ok(await option.isChecked());
    await optionText.tap();
    assert.ok(!await option.isChecked());
    assert.equal(openings, 0, 'The image option must not open the file chooser');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), choose.tap()]);
    assert.equal(openings, 1);
    await chooser.setFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(fixture()) });
    await page.waitForSelector('#archive[href]');
    const binary = await download(page, '.attachment:nth-child(3) .download', 'данные.bin');
    assert.deepEqual(binary, Buffer.from([0, 255, 1, 128, 10]));
    const zip = await download(page, '#archive', 'sample.zip');
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt16LE(zip.length - 12), 3);
    await optionText.tap();
    await page.waitForSelector('#archive[href]');
    assert.ok(await option.isChecked());
    await option.tap();
    await page.waitForSelector('#archive[href]');
    assert.ok(!await option.isChecked());
    assert.equal(openings, 1, 'Rescanning must not open the file chooser');
    await page.click('#clear');
    await option.tap();
    await page.setInputFiles('#pdf', { name: 'mixed.pdf', mimeType: 'application/pdf', buffer: Buffer.from(imageFixture()) });
    await page.waitForSelector('#image-archive[href]');
    const png = await download(page, '#images .attachment:first-child .download', 'page-1-image-1 (2).png');
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), 2);
    assert.equal(png.readUInt32BE(20), 1);
    const attachments = await download(page, '#archive', 'mixed-attachments.zip');
    const images = await download(page, '#image-archive', 'mixed-images.zip');
    assert.equal(attachments.readUInt16LE(attachments.length - 12), 2);
    assert.equal(images.readUInt16LE(images.length - 12), 3);
    assert.ok(attachments.includes('original') && !attachments.includes(png));
    assert.ok(images.includes(png) && !images.includes('original'));
    assert.deepEqual(await cachedFiles(), installed);

    // A surviving registration alone must never trigger "Ready offline".
    await page.evaluate(async names => {
      for (const name of names) {
        const cache = await caches.open(name);
        await cache.delete('./vendor/pdfjs/pdf.mjs');
        await cache.delete('./');
      }
    }, cacheNames);
    await page.goto(home);
    await page.waitForSelector(failed);
    assert.equal(await page.isVisible(ready), false);
    online = true;
    await page.reload();
    await page.waitForSelector(ready);
    assert.deepEqual(await cachedFiles(), installed);
    assert.deepEqual(engineRequests, ['vendor/pdfjs/pdf.mjs']);
    await page.evaluate(names => Promise.all(names.map(name => caches.delete(name))), cacheNames);
    await page.reload();
    await page.waitForSelector(ready);
    assert.deepEqual(await cachedFiles(), installed);

    // A UI-only update must reuse both large modules even with the HTTP cache disabled.
    engineRequests.length = 0;
    update = true;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration.update();
      if (registration.waiting) return;
      const worker = registration.installing;
      await new Promise((resolve, reject) => {
        worker.onstatechange = () => {
          if (worker.state === 'installed') resolve();
          if (worker.state === 'redundant') reject(new Error('Update failed'));
        };
      });
    });
    assert.deepEqual(engineRequests, []);
    assert.ok((await page.evaluate(() => caches.keys())).some(name => name.endsWith('vNext')));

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
