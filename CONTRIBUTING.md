# Working on PDF Unpack

## Browser compatibility

Use an up-to-date browser when possible. [PDF.js lists Safari 18+ and Chrome 125+ for its legacy build](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions#which-browsersenvironments-are-supported). PDF Unpack also supports older browsers on a best-effort basis.

Both browser suites passed in Playwright on WebKit (15.4, 16.4, 27.2) and Chromium (92, 93, 96, 160). These are desktop engine checks. Phone installation, system sharing and file handling still need testing on physical devices.

If the browser blocks site data, you can still extract and download files while the app is open. Offline launches and saved language and image preferences depend on browser storage.

## Privacy and limits

- The app never uploads PDFs, passwords, attachments or images. It keeps the selected file in memory for rescans until you clear or replace it. Only the language and image preferences go into local storage. Downloaded and shared files remain wherever you save or send them.
- The service worker caches only app resources. PDF.js and icons ship with the app. There are no CDNs, analytics or remote fonts.
- The app reads parts of the local PDF as needed. There is no fixed file size cutoff. PDF.js still reserves a buffer the size of the document and may need to read the whole file. Large PDFs or expanded attachments can exceed the device's available memory.
- The default scan checks the standard `/Names/EmbeddedFiles` catalog and page file annotations. PDF.js does not expose files referenced only by `/AF` through these APIs.
- With **Include page images** enabled, the app also reads PDF.js page operators and saves decoded raster images as PNGs. It skips text, vector paths, standalone stencil masks and annotation appearances. It exports the underlying picture before page-level cropping or rotation. The PNG may include areas hidden on the page. Original image names, metadata and compressed bytes are unavailable through this API.
- The first occurrence of a shared PDF image reference determines its page and filename. Separate inline images can look identical. Image decoding and PNG encoding can take extra time and memory, especially for scanned documents. Changing the option rescans the PDF and can prompt for its password again.
- Duplicate references and identical files with the same name are merged. Different files with matching names get suffixes such as `report (2).csv`. Paths and unsafe filename characters are stripped or replaced.
- Each group with multiple files has a separate ZIP. The archives store the same bytes as individual downloads without recompression. Individual downloads remain available if a ZIP cannot be created. Extracted files and ZIPs have no extra password protection.
- The app does not run PDF scripts or render attachments. Only open files from sources you trust.

## Develop and check

No build step or npm installation is required. Serve this directory with any static HTTP server that serves `.mjs` as JavaScript. For example, run the following from the project root.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local app](http://localhost:8080/) on the same computer. Use a trusted HTTPS origin for phone installation. A plain HTTP LAN address cannot provide the service worker, and opening `index.html` through `file://` cannot run the app.

Run both browser checks and look for **PASS**.

- [Full checks](http://localhost:8080/tests/) exercise real PDFs, catalog and page attachments, duplicate handling, exact binary contents, Cyrillic filenames, damaged documents, partial results, ZIP contents and password retries. They also cover selection, drop, cancellation, language changes, and simulated browser install and share events. The [encrypted test PDF](tests/locked.pdf) has password `test` and contains `readme.txt`.
- [Legacy checks](http://localhost:8080/tests/?legacy) remove `Object.hasOwn`, `Promise.withResolvers`, `Promise.try` and `URL.parse` in the page and worker. They also remove `OffscreenCanvas` in the worker to test pixel conversion on older devices. Both suites check RGB, monochrome and inline images, repeated references, attachment name collisions, blocked or unavailable service workers and ZIP creation and cancellation without `AbortSignal.throwIfAborted` or `reason`.

Run `node tools/size.mjs` to see the raw bytes and estimated gzip size of each offline asset. The report counts both cached launch URLs and leaves PNGs as stored. Actual downloads vary with HTTP compression, cache reuse and requests made before the service worker takes control.

Run `python3 tools/prepare-pdfjs.py --check` to verify the changes in both PDF.js files and their cache key. Removing APIs in a modern browser cannot reproduce syntax errors in an older engine. When updating PDF.js, also run the full checks in an older browser.

For an automated offline check, run `node --test tests/offline.cjs` with the optional `playwright` package and its Chromium and WebKit browsers installed. The test starts its own local server under `/pdf-unpack/`, restarts each browser with the server disconnected, verifies downloads and tests recovery after partial and complete cache loss. It also checks that an interface update reuses PDF.js. It uses temporary browser profiles.

Before calling a release device-tested, verify on a physical iPhone and Android phone.

- Install from Safari and Chrome. Check the icon, app name and standalone launch.
- Try a local PDF, a cloud file, a wrong password, cancellation and repeated selection.
- Turn on page images and check that the choice survives relaunch. Download one file and both group ZIPs. Check their names and bytes, and confirm the archives contain only their own group's files. Share to the intended apps and cancel the share sheet.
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
