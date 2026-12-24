# PDF Unpack

Save and share files embedded in a PDF. Everything runs on your device, including password handling and ZIP creation.

**[Open PDF Unpack](https://mahenzon.github.io/pdf-unpack/)**

<p>
  <img src="docs/screenshot.png" width="320" alt="Choose PDF on a phone">
  <img src="docs/results.png" width="320" alt="Three attachments with file types, sharing, individual downloads and a ZIP download">
</p>

## Use it

1. Tap **Choose PDF** or drop one PDF onto the page. Extraction starts immediately. For an email attachment, save the PDF to Files or Downloads first.
2. Enter the document password if prompted. You can retry or cancel. If part of the PDF is unreadable, a warning appears alongside any recovered files.
3. Use **Download** (down arrow) to save a file or **Open in…** (up arrow) to share it with another app. On small screens with multiple attachments, each row shows icons. **Download all (ZIP)** saves the entire list.
4. Tap **Choose another PDF** to start again. **Clear** removes the current results from the app. **Cancel** stops a scan.

**Open in…** appears when the browser supports sharing that file type. Android Chrome can still refuse some extensions such as `.saga`. If this happens, download the file and share it from Files or Downloads. Cancelling the share sheet lets you try again.

**Share app** in the footer shares only the [public PDF Unpack link](https://mahenzon.github.io/pdf-unpack/). It never includes the open PDF or its attachments. If sharing is unavailable, the app copies the link or shows it for manual copying.

The app starts in Russian for Russian browser locales and English otherwise. The language selector remembers your choice when browser storage is available.

## Install on your phone

Open the HTTPS site in your browser and tap **Install app**. If the browser offers a native install prompt, confirm it. You can also use the browser menu.

- **iPhone or iPad** — In Safari, tap **Share → Add to Home Screen**. Enable **Open as Web App** if offered, then tap **Add**.
- **Android** — In Chrome, tap **⋮ → Add to Home screen → Install**. Some versions show **Install app** directly in the menu.

Launch from the new icon once while online. Wait for **Ready offline**. You can then close and reopen the app, unlock PDFs, extract attachments and save files or ZIPs in airplane mode. Download the source PDF from iCloud or other cloud storage first.

The app checks for missing app files on launch. If the browser clears storage or you see **Offline access failed**, reopen the installed app while online and wait for **Ready offline** again. Your documents are never added to this cache.

The app opens PDFs through its picker. To use a document from another app, save it locally and select it here. Direct receipt through the phone's share menu is unsupported.

## Browser compatibility

Use an up-to-date browser when possible. [PDF.js lists Safari 18+ and Chrome 125+ for its legacy build](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions#which-browsersenvironments-are-supported). PDF Unpack also supports older browsers on a best-effort basis.

Both browser suites passed in Playwright on WebKit (15.4, 16.4, 27.2) and Chromium (92, 93, 96, 160). These are desktop engine checks. Phone installation, system sharing and file handling still need testing on physical devices.

If the browser blocks site data, you can still extract and download attachments while the app is open. Offline launches and saved language preferences depend on browser storage.

## Privacy and limits

- The app never uploads PDFs, passwords or attachments. It keeps no document history. Downloaded and shared files remain wherever you save or send them.
- The service worker caches only app resources. PDF.js and icons ship with the app. There are no CDNs, analytics or remote fonts.
- The app reads parts of the local PDF as needed. There is no fixed file size cutoff. PDF.js still reserves a buffer the size of the document and may need to read the whole file. Large PDFs or expanded attachments can exceed the device's available memory.
- The extractor checks the standard `/Names/EmbeddedFiles` catalog and page file annotations. PDF.js does not expose files referenced only by `/AF` through these APIs. Page text, page images and external links are outside the scope of the extractor.
- Duplicate references and identical files with the same name are merged. Different files with matching names get suffixes such as `report (2).csv`. Paths and unsafe filename characters are stripped or replaced.
- ZIP downloads store the original bytes without recompression. Individual downloads remain available if a ZIP cannot be created. Extracted files and ZIPs have no extra password protection.
- The app does not run PDF scripts or render attachments. Only open files from sources you trust.

## Develop and check

No build step or npm installation is required. Serve this directory with any static HTTP server that serves `.mjs` as JavaScript. For example, run the following from the project root.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local app](http://localhost:8080/) on the same computer. Use a trusted HTTPS origin for phone installation. A plain HTTP LAN address cannot provide the service worker, and opening `index.html` through `file://` cannot run the app.

Run both browser checks and look for **PASS**.

- [Full checks](http://localhost:8080/tests/) exercise real PDFs, catalog and page attachments, duplicate handling, exact binary contents, Cyrillic filenames, damaged documents, partial results, ZIP contents and password retries. They also cover selection, drop, cancellation, language changes, and simulated browser install and share events. The [encrypted test PDF](tests/locked.pdf) has password `test` and contains `readme.txt`.
- [Legacy checks](http://localhost:8080/tests/?legacy) remove `Object.hasOwn`, `Promise.withResolvers`, `Promise.try` and `URL.parse` in the page and worker. This exercises the workaround for the iPadOS 16.6.1 startup issue and PDF.js fallbacks. Both suites check blocked or unavailable service workers and ZIP creation and cancellation without `AbortSignal.throwIfAborted` or `reason`.

Run `node tools/size.mjs` to see the raw bytes and estimated gzip size of each offline asset. The report counts both cached launch URLs and leaves PNGs as stored. Actual downloads vary with HTTP compression, cache reuse and requests made before the service worker takes control.

Run `python3 tools/prepare-pdfjs.py --check` to verify the changes in both PDF.js files and their cache key. Removing APIs in a modern browser cannot reproduce syntax errors in an older engine. When updating PDF.js, also run the full checks in an older browser.

For an automated offline check, run `node --test tests/offline.cjs` with the optional `playwright` package and its Chromium and WebKit browsers installed. The test starts its own local server under `/pdf-unpack/`, restarts each browser with the server disconnected, verifies downloads and tests recovery after partial and complete cache loss. It also checks that an interface update reuses PDF.js. It uses temporary browser profiles.

Before calling a release device-tested, verify on a physical iPhone and Android phone.

- Install from Safari and Chrome. Check the icon, app name and standalone launch.
- Try a local PDF, a cloud file, a wrong password, cancellation and repeated selection.
- Download one file and a ZIP. Open the saved files and check their names and bytes. Share to the intended apps and cancel the share sheet.
- After **Ready offline**, close the app and reopen in airplane mode. Extract a locally stored PDF with multiple attachments. Check that the download icons are visible and the files and ZIP can be saved.
- Check an update with a document open, then close all app windows and relaunch.

## Publish and update

The GitHub Pages configuration uses **Settings → Pages → Deploy from a branch → master → /(root)**. Keep `.nojekyll`. All runtime URLs are relative so the app also works under `/pdf-unpack/`.

1. Add any new runtime assets to `ASSETS` in `sw.js` and change the cache version whenever a cached file changes.
2. Run the browser checks, inspect the interface and commit on `master`.
3. Pushing `master` publishes through GitHub Pages. Verify the deployed site before tagging a release.

An online visit downloads updates. Close all open windows and reopen the app to activate a waiting update. For a rollback, restore the desired app files in a new commit and use a new cache version.

## Licenses

- Application code, app icons and folder illustration — [MIT](LICENSE).
- [Tabler Icons 3.57.0](https://github.com/tabler/tabler-icons/tree/v3.57.0), selected outline symbols — [MIT](vendor/tabler/LICENSE).
- [PDF.js 6.3.289](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.3.289.tgz), legacy build — [Apache-2.0](vendor/pdfjs/LICENSE). The initial vendoring process verified SHA-512 against npm metadata.

## Updating PDF.js

Replace both `vendor/pdfjs/pdf.mjs` and `vendor/pdfjs/pdf.worker.mjs` from the same legacy build. Run `python3 tools/prepare-pdfjs.py` after replacing the files or editing `compat.js`. The script derives the PDF.js cache key in `sw.js` from both prepared modules so interface updates can reuse them. Bump the app cache version and rerun the checks.

The script rewrites the two class static initialization blocks as private static field initializers so older engines can parse them. It also bundles `compat.js` into the worker. WebKit 15.4 can bypass the offline cache for worker imports and external SVG symbols, so the worker and the icons in `index.html` are self-contained.

The script also changes the worker's `GetAttachmentContent` reply to transfer only the attachment bytes. This avoids copying the entire PDF buffer for each uncompressed attachment. If the script reports an unexpected layout, review the new PDF.js code and update the matching rules before shipping.
