# PDF Unpack

Extract embedded files from PDFs right in your browser. Private, offline-ready, and mobile-friendly.

**[Open PDF Unpack](https://mahenzon.github.io/pdf-unpack/)**

![PDF Unpack interface](docs/screenshot.png)

## Use it

1. Choose a PDF from your device or iCloud Drive. Extraction starts immediately.
2. Use **Share** or **Download** next to an attachment.
3. Use **Clear** to remove the current results from the app, or **Cancel** while processing.

The interface supports English and Russian. It starts in your browser's language (English for languages other than Russian); the language selector remembers your choice on this device when browser storage is available.

A password dialog appears for encrypted PDFs. PDFs without attachments and damaged documents produce separate messages. Sharing depends on the browser and file type; downloading is the fallback.

## Install on iPhone

Open the site in **Safari → Share → Add to Home Screen**. If offered, enable **Open as Web App**. Launch PDF Unpack from its icon while online and wait for **Ready to work offline**.

From Mail, use **Share → Save to Files**, then select the PDF in PDF Unpack. Direct receipt of PDFs through the iPhone share sheet is not supported by this app.

For offline use, the PDF itself must already be downloaded from iCloud. If the system or user clears site data, open the app online again to prepare its cache.

## Privacy and limits

- PDFs, passwords, and attachments are processed in memory on your device. They are not uploaded or saved in an app history. Files you download or share remain wherever you save or send them.
- The service worker caches app resources only. PDF.js is bundled locally; there are no CDNs, analytics, or external fonts.
- PDF inputs are limited to 100 MB. Decompressed attachments and parsing can require more memory than the input size; large documents may exceed your device's available memory.
- Extracts attachments from the standard `/Names/EmbeddedFiles` catalog and page file annotations. Files available only through `/AF`, without either of those entries, are not exposed by the PDF.js APIs used here.
- Does not extract page text, page images, or external file links.
- Repeated attachments with the same name and bytes are merged. Different files with the same name remain separate.
- PDF scripts are not executed, and PDF pages and attachments are not rendered as HTML.

## Develop and check

No build step, npm installation, or application server is needed. Use any static HTTP server, for example:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://localhost:8080/`. Python is only an optional development server; nothing needs installing on the iPhone. Do not open `index.html` through `file://`: modules and the service worker require localhost HTTP or HTTPS.

Open `http://localhost:8080/tests/` and expect **PASS**. The dependency-free browser checks generate real PDFs and cover catalog and page attachments, duplicates, identical filenames, Cyrillic names, exact binary bytes, empty and damaged PDFs, filename sanitization, automatic extraction, clearing, and language switching/persistence.

Before calling a release device-tested, check on a real iPhone:

- Safari and Home Screen launch, including the icon and app name.
- Sharing to the intended apps, cancelling the share sheet, and downloading.
- Correct/wrong PDF passwords and cancellation.
- Repeated selection, large documents, and cancellation during processing.
- Relaunching in airplane mode after caching; use an already-downloaded PDF.
- Receiving an update after an online launch and closing all app windows.

**v1.0.0: real-iPhone validation is pending and will be performed after publication.** Desktop browser checks do not replace it.

## Publish and update

This repository publishes from **`master`**, using **Settings → Pages → Deploy from a branch → master → /(root)**. Keep `.nojekyll`. All app URLs are relative so it works under `/pdf-unpack/`.

1. Make changes and update the cache version in `sw.js` whenever cached resources change.
2. Run the browser checks, inspect the UI, and commit on `master`.
3. Push `master`; GitHub Pages deploys the branch automatically.
4. Verify the deployed site, then tag the tested commit and create a GitHub Release.

A GitHub Release records a version; it is not the deployment trigger. An installed copy loads updates on an online visit. Close all its windows and reopen to activate the update without interrupting an open document. To roll back, restore the desired app files in a new commit and use a new cache version, then redeploy.

## License and dependency

Application code and icons: [MIT](LICENSE).

Bundled PDF.js **6.3.289**, legacy build: [Apache-2.0](vendor/pdfjs/LICENSE). Upstream package: [pdfjs-dist 6.3.289](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.3.289.tgz). The initial vendoring process verified SHA-512 against npm metadata.

To update PDF.js, replace both `vendor/pdfjs/pdf.mjs` and `vendor/pdfjs/pdf.worker.mjs` with files from the same version, rerun checks, and update the service-worker cache version.
