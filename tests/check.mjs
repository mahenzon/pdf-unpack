// Small, real PDF fixtures: no test framework or fixture-generation dependencies.
export function fixture({ empty = false, broken = false, firstId = 'one', second = 'second attachment\n', pageSize = 0 } = {}) {
  const unicode = value => '<FEFF' + Array.from(value, c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
  const stream = value => `<< /Type /EmbeddedFile /Length ${value.length} >>\nstream\n${value}\nendstream`;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${empty ? '' : `/Names << /EmbeddedFiles << /Names [(${firstId}) 4 0 R (two) 6 0 R] >> >>`} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 12 0 R ${empty ? '' : '/Annots [8 0 R 11 0 R]'} >>`,
    `<< /Type /Filespec /F (same.txt) /EF << /F ${broken ? '99' : '5'} 0 R >> >>`,
    stream('first attachment\n'),
    '<< /Type /Filespec /F (same.txt) /EF << /F 7 0 R >> >>',
    stream(second),
    '<< /Type /Annot /Subtype /FileAttachment /Rect [0 0 20 20] /FS 9 0 R >>',
    `<< /Type /Filespec /F (binary.bin) /UF ${unicode('данные.bin')} /EF << /F 10 0 R >> >>`,
    stream('\x00\xff\x01\x80\x0a'),
    '<< /Type /Annot /Subtype /FileAttachment /Rect [30 0 50 20] /FS 4 0 R >>',
    `<< /Length ${pageSize} >>\nstream\n${' '.repeat(pageSize)}\nendstream`,
  ];
  return buildPDF(objects);
}

// The same RGB image appears three times across two pages. An attachment on
// the second page has the name the first generated PNG would otherwise use.
export function imageFixture({ attachment = true } = {}) {
  const stream = (dict, data) => `<< ${dict} /Length ${data.length} >>\nstream\n${data}\nendstream`;
  const image = '/Type /XObject /Subtype /Image';
  const page = '/Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /Photo 7 0 R /Scan 8 0 R >> >>';
  return buildPDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    `<< ${page} /Contents 5 0 R >>`,
    `<< ${page} /Contents 6 0 R ${attachment ? '/Annots [9 0 R 11 0 R]' : ''} >>`,
    stream('', 'q 40 0 0 30 0 0 cm /Photo Do Q q 40 0 0 30 0 40 cm /Photo Do Q'),
    stream('', 'q 20 0 0 10 0 0 cm /Photo Do Q q 30 0 0 20 0 30 cm /Scan Do Q\n' +
      'q 10 0 0 10 0 70 cm BI /W 1 /H 1 /CS /RGB /BPC 8 ID \x00\xff\x00 EI Q'),
    stream(`${image} /ColorSpace /DeviceRGB /Width 2 /Height 1 /BitsPerComponent 8`, '\xff\x00\x00\x00\x00\xff'),
    stream(`${image} /ColorSpace /DeviceGray /Width 3 /Height 2 /BitsPerComponent 1`, '\xa0\x40'),
    '<< /Type /Annot /Subtype /FileAttachment /Rect [40 40 50 50] /FS << /Type /Filespec /F (page-1-image-1.png) /EF << /F 10 0 R >> >> >>',
    stream('/Type /EmbeddedFile', 'original'),
    '<< /Type /Annot /Subtype /FileAttachment /Rect [60 60 70 70] /FS << /Type /Filespec /F (notes.txt) /EF << /F 12 0 R >> >> >>',
    stream('/Type /EmbeddedFile', 'notes'),
  ]);
}

function buildPDF(objects) {
  let pdf = '%PDF-1.7\n';
  const offsets = [0];
  for (const [i, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, c => c.charCodeAt(0));
}

export async function checkSelection() {
  const { preferredLanguage, languageKey } = await import('../i18n.js');
  const assert = (condition, text) => { if (!condition) throw new Error(text); };
  for (const [saved, browser, expected] of [
    [null, 'ru-RU', 'ru'], [null, 'ru', 'ru'], [null, 'RU-ru', 'ru'],
    [null, 'en-GB', 'en'], [null, 'fr-FR', 'en'], [null, '', 'en'],
    ['en', 'ru-RU', 'en'], ['ru', 'en-US', 'ru'], ['invalid', 'ru', 'ru'],
  ]) assert(preferredLanguage(saved, browser) === expected, 'Language preference/fallback mismatch');
  const saved = localStorage.getItem(languageKey);
  const imagePreference = 'pdf-unpack-include-images';
  const savedImages = localStorage.getItem(imagePreference);
  localStorage.removeItem(languageKey);
  localStorage.removeItem(imagePreference);
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.src = '../?launch=example#local';
  try {
    await new Promise(resolve => { frame.onload = resolve; document.body.append(frame); });
    const doc = frame.contentDocument;
    let shareError = null, shared, copied;
    Object.defineProperties(frame.contentWindow.navigator, {
      clipboard: { configurable: true, value: { writeText: async text => { copied = text; } } },
      canShare: { configurable: true, value: () => true },
      share: { configurable: true, value: async data => {
        shared = data;
        if (shareError) throw new DOMException('Test share failure', shareError);
      } },
    });
    assert(doc.documentElement.lang === preferredLanguage(null, navigator.language), 'Initial language must match browser');
    const select = doc.getElementById('language');
    const changeLanguage = language => { select.value = language; select.dispatchEvent(new Event('change')); };
    changeLanguage('en');
    assert(doc.title === 'PDF Unpack', 'English page title');
    const waitFor = async (condition, label) => {
      const deadline = Date.now() + 10000;
      while (!condition() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      assert(condition(), label);
    };
    const appURL = 'https://mahenzon.github.io/pdf-unpack/';
    const shareApp = doc.getElementById('share-app');
    const appShareStatus = doc.getElementById('app-share-status');
    const appLink = doc.getElementById('app-link');
    const clickShareApp = async () => {
      shared = copied = null;
      shareApp.click();
      await waitFor(() => !shareApp.disabled, 'Share app must allow retry');
    };
    await clickShareApp();
    assert(shared?.url === appURL && Object.keys(shared).length === 1 && !copied,
      'Share only the public URL, without launch parameters or local paths');
    shareError = 'AbortError';
    await clickShareApp();
    assert(shared?.url === appURL && !copied && !appShareStatus.textContent && appLink.hidden,
      'Cancelling app sharing must leave the clipboard alone');
    shareError = 'NotAllowedError';
    await clickShareApp();
    assert(copied === appURL && appShareStatus.textContent === 'App link copied', 'Copy the link if sharing is denied');
    shareError = null;
    const install = doc.getElementById('install');
    if (!install.hidden) {
      let prompted = 0;
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { prompted++; };
      frame.contentWindow.dispatchEvent(event);
      install.click();
      assert(event.defaultPrevented && prompted === 1, 'Offer native install only after a click');
      install.click();
      const instructions = doc.getElementById('install-dialog');
      assert(instructions.open && instructions.textContent.includes('Safari') && instructions.textContent.includes('Chrome'),
        'Fall back to both mobile install instructions when the prompt is spent');
      instructions.querySelector('button').click();
      frame.contentWindow.dispatchEvent(new Event('appinstalled'));
      assert(install.hidden, 'Hide install after appinstalled');
    }
    const input = doc.getElementById('pdf');
    const parserURL = new URL('../vendor/pdfjs/pdf.mjs', location.href).href;
    assert(!input.disabled && !frame.contentWindow.performance.getEntriesByName(parserURL).length,
      'The picker and install controls must work before the PDF engine loads');
    const selectFile = data => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([data], 'test.pdf', { type: 'application/pdf' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
    };
    for (const empty of [false, true]) {
      selectFile(fixture({ empty }));
      if (!input.disabled) throw new Error('File selection must start extraction immediately');
      changeLanguage('ru');
      assert(doc.getElementById('status').textContent === 'Открываю PDF…' && input.disabled, 'Switch language during extraction');
      await waitFor(() => !input.disabled, 'Extraction timed out');
      const expected = empty ? 'В этом PDF нет вложенных файлов.' : 'Вложения (3)';
      assert(doc.getElementById('results').hidden === empty, 'Hide the attachment list when no files were found');
      if (doc.getElementById('status').textContent !== expected || doc.querySelectorAll('.attachment').length !== (empty ? 0 : 3)) {
        throw new Error('Selection must automatically show attachments and replace previous results');
      }
      const link = doc.querySelector('.download');
      const href = link?.href;
      changeLanguage('en');
      assert(doc.getElementById('status').textContent === (empty ? 'This PDF has no attached files.' : 'Attachments (3)'), `Translate existing results: ${doc.getElementById('status').textContent}`);
      const archive = doc.getElementById('archive');
      if (!link) assert(archive.hidden && !archive.href, 'Clear ZIP on document replacement');
      if (link) {
        await waitFor(() => archive.href, 'ZIP download did not become ready');
        assert(archive.download === 'test.zip', 'Use source name for ZIP');
        const zip = new DataView(await (await fetch(archive.href)).arrayBuffer());
        assert(zip.getUint32(0, true) === 0x04034b50 && zip.getUint32(zip.byteLength - 22, true) === 0x06054b50 &&
          zip.getUint16(zip.byteLength - 12, true) === 3, 'Expected a ZIP with three entries');
        let entry = zip.getUint32(zip.byteLength - 6, true);
        const checksums = [0xa6362009, 0x5126b1d5, 0xc2b3ea8e];
        for (const [i, download] of [...doc.querySelectorAll('.download')].entries()) {
          const offset = zip.getUint32(entry + 42, true);
          const length = zip.getUint16(entry + 28, true);
          const name = new TextDecoder().decode(new Uint8Array(zip.buffer, entry + 46, length));
          assert(name === download.download && zip.getUint32(entry + 16, true) === checksums[i],
            'ZIP directory must match the download names and CRCs');
          const payload = new Uint8Array(zip.buffer, offset + 30 + length, zip.getUint32(entry + 20, true));
          assert(String(payload) === String(new Uint8Array(await (await fetch(download.href)).arrayBuffer())),
            'ZIP member must match the individual file');
          entry += 46 + length;
        }
        assert(link.textContent.trim() === 'Download' && link.href === href, 'Switch preserves download URL');
        assert(link.getAttribute('aria-label') === 'Download same.txt', 'Translate accessible download label');
        assert(doc.querySelector('.metadata').textContent === '17 B' &&
          doc.querySelector('.attachment .file-icon').dataset.type === 'TXT', 'Separate file size and extension');
        const share = doc.querySelector('.share');
        assert([...doc.querySelectorAll('.share')].every(button => button.textContent.trim() === 'Open in…'), 'All file types must use Open in…');
        assert(share.getAttribute('aria-label') === 'Open in… (same.txt)', 'Accessible open label');
        assert(share.title === 'Open in…' && link.title === 'Download', 'Localize compact action tooltips');
        const initialStatus = doc.getElementById('status').textContent;
        await clickShareApp();
        assert(shared?.url === appURL && Object.keys(shared).length === 1 && !copied &&
          link.href === href && archive.href && doc.getElementById('status').textContent === initialStatus,
          'App sharing must exclude the PDF and files and preserve extraction results');
        for (const error of [null, 'AbortError', 'DataError', 'NotAllowedError']) {
          shareError = error;
          shared = null;
          share.click();
          assert(shared?.files?.length === 1 && !shared.url && !shared.text, 'Share one file directly on click');
          const [sharedFile] = shared.files;
          await new Promise(resolve => setTimeout(resolve, 0));
          assert(sharedFile.name === 'same.txt' && sharedFile.type === 'text/plain' &&
            await sharedFile.text() === 'first attachment\n', 'Share must receive the original file');
          assert(share.disabled === (error === 'NotAllowedError'), 'Browser denial must disable Share; cancellation/transient errors must allow retry');
          assert(link.href === href && !doc.getElementById('results').hidden, 'Share failure must preserve Download and extracted files');
          if (!error || error === 'AbortError') assert(doc.getElementById('status').textContent === initialStatus, 'Sharing or cancelling must not show an error');
          else assert(doc.querySelector('.share-error').textContent.includes('Download'), 'Share failure must explain the download fallback');
        }
        shareError = null;
        doc.querySelectorAll('.share')[2].click();
        const [binary] = shared.files;
        assert(binary instanceof frame.contentWindow.File && binary.name === 'данные.bin' &&
          binary.type === 'application/octet-stream' && String(new Uint8Array(await binary.arrayBuffer())) === '0,255,1,128,10',
          'Share the selected binary attachment with its original name and bytes');
      }
    }
    doc.getElementById('clear').click();
    if (input.value || doc.getElementById('status').textContent) throw new Error('Clear must reset selection');
    const option = doc.getElementById('include-images');
    assert(!option.checked, 'Images must be opt-in');
    selectFile(imageFixture({ attachment: false }));
    await waitFor(() => !input.disabled, 'Default scan timed out');
    assert(doc.getElementById('results').hidden, 'Pictures alone must not count as attachments');
    option.click();
    assert(input.disabled && option.disabled, 'Changing the option rescans the current PDF');
    const imageArchive = doc.getElementById('image-archive');
    await waitFor(() => !input.disabled && imageArchive.href, 'Image scan and ZIP timed out');
    assert(doc.querySelectorAll('.thumbnail').length === 3 && doc.querySelector('.metadata').textContent.includes('2 × 1') &&
      doc.getElementById('images-title').textContent === 'Page images (3)' && doc.getElementById('attachments').hidden,
      'Image previews, dimensions and count without an empty attachment group');
    doc.querySelector('.share').click();
    assert(shared.files[0].name === 'page-1-image-1.png' && shared.files[0].type === 'image/png', 'Share the image as a PNG');
    changeLanguage('ru');
    assert(doc.getElementById('status').textContent.includes('(3)') && doc.getElementById('image-option').textContent.includes('страниц'),
      'Translate image controls and results');
    changeLanguage('en');
    selectFile(imageFixture());
    const attachmentArchive = doc.getElementById('archive');
    await waitFor(() => !input.disabled && attachmentArchive.href && imageArchive.href, 'Separate group ZIPs timed out');
    assert(doc.querySelectorAll('#attachments .download').length === 2 && doc.querySelectorAll('#images .download').length === 3 &&
      attachmentArchive.download === 'test-attachments.zip' && imageArchive.download === 'test-images.zip',
      'Each group gets its own files and ZIP name');
    option.click();
    await waitFor(() => !input.disabled, 'Restoring attachment-only results timed out');
    assert(!doc.querySelector('.thumbnail') && !imageArchive.href && doc.querySelectorAll('.download').length === 2 &&
      localStorage.getItem(imagePreference) === 'false', 'Remember opt-out and keep only attachments');
    doc.getElementById('clear').click();
    option.click();
    const drop = new DataTransfer();
    const droppedPDF = new File([fixture()], 'drop.pdf', { type: 'application/pdf' });
    drop.items.add(droppedPDF);
    drop.items.add(droppedPDF);
    const picker = doc.getElementById('picker');
    const drag = new Event('dragover', { cancelable: true });
    Object.defineProperty(drag, 'dataTransfer', { value: drop });
    frame.contentWindow.dispatchEvent(drag);
    assert(drag.defaultPrevented && picker.classList.contains('dragging'), 'Highlight the PDF drop target');
    const dropFiles = () => {
      const event = new Event('drop', { cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: drop });
      frame.contentWindow.dispatchEvent(event);
      assert(event.defaultPrevented, 'Dropping files must not leave the app');
      assert(!picker.classList.contains('dragging'), 'Dropping must remove the highlight');
    };
    dropFiles();
    assert(doc.getElementById('drop-error').textContent && !input.disabled, 'Explain multiple-file drops');
    drop.items.remove(1);
    dropFiles();
    assert(input.disabled && !doc.getElementById('drop-error').textContent, 'Drop begins extraction');
    doc.getElementById('clear').click();
    assert(!input.disabled && option.checked && !doc.getElementById('intro').hidden, 'Cancel preserves the image preference');
    selectFile('');
    assert(doc.getElementById('status').textContent.includes('empty'), 'Empty file needs a specific error');
    selectFile('invalid');
    await waitFor(() => !input.disabled, 'Invalid file did not finish');
    assert(doc.getElementById('status').classList.contains('error') && doc.getElementById('results').hidden,
      'Malformed file must show an error, never cancelled results');
    Object.defineProperty(frame.contentWindow.navigator, 'canShare', {
      configurable: true, value: () => { throw new Error('Unsupported file type'); },
    });
    selectFile(fixture({ broken: true }));
    await waitFor(() => !input.disabled, 'Partial scan did not finish');
    assert(!doc.getElementById('results').hidden && doc.querySelectorAll('.download').length === 2 && doc.querySelector('.share').hidden &&
      doc.getElementById('status').classList.contains('error'), 'Show partial warning and downloads without sharing');
    assert(!input.value, 'Picker must allow same-file retry');
    // Generated with pypdf, one text attachment, document password "test".
    const encrypted = await (await fetch('./locked.pdf')).blob();
    const dialog = doc.getElementById('password-dialog');
    const password = doc.getElementById('password');
    const openLocked = async () => {
      selectFile(encrypted);
      await waitFor(() => dialog.open, 'Password prompt missing');
    };
    await openLocked();
    dialog.querySelector('[value="cancel"]').click();
    await waitFor(() => !input.disabled && !dialog.open, 'Password cancellation must reset the picker');
    await openLocked();
    password.value = 'incorrect';
    dialog.querySelector('[value="open"]').click();
    await waitFor(() => dialog.open && doc.getElementById('password-message').textContent.includes('Incorrect'),
      'Incorrect password must allow a retry');
    assert(!password.value, 'Remove rejected password');
    password.value = 'test';
    dialog.querySelector('[value="open"]').click();
    await waitFor(() => !input.disabled, 'Unlock timed out');
    assert(doc.getElementById('archive').hidden, 'No ZIP action for one attachment');
    assert(!password.value && doc.querySelector('.download')?.download === 'readme.txt', 'Unlock the attachment');
    assert(await (await fetch(doc.querySelector('.download').href)).text() === 'Unlocked!\n', 'Decrypted bytes');
    doc.getElementById('clear').click();
    changeLanguage('ru');
    Object.defineProperty(frame.contentWindow.navigator, 'share', { configurable: true, value: undefined });
    await clickShareApp();
    assert(copied === appURL && appShareStatus.textContent === 'Ссылка на приложение скопирована',
      'Provide localized copy feedback without Web Share');
    Object.defineProperty(frame.contentWindow.navigator, 'clipboard', { configurable: true, value: undefined });
    await clickShareApp();
    assert(!appLink.hidden && appLink.readOnly && appLink.value === appURL &&
      appShareStatus.textContent.includes('Скопируйте'), 'Show a selectable URL if clipboard access is unavailable');
    assert(localStorage.getItem(languageKey) === 'ru', 'Remember explicit language');
    await new Promise(resolve => { frame.onload = resolve; frame.contentWindow.location.reload(); });
    assert(frame.contentDocument.documentElement.lang === 'ru' && frame.contentDocument.getElementById('language').value === 'ru', 'Restore language after reload');
    assert(frame.contentDocument.getElementById('include-images').checked, 'Restore image opt-in after reload');
    frame.contentDocument.getElementById('include-images').click();
    await new Promise(resolve => { frame.onload = resolve; frame.contentWindow.location.reload(); });
    assert(!frame.contentDocument.getElementById('include-images').checked, 'Restore image opt-out after reload');
    return 'OK: install actions, language, selection, drop, cancel, ZIP contents, file sharing, app link sharing, copy fallback and password retry';
  } finally {
    if (saved === null) localStorage.removeItem(languageKey);
    else localStorage.setItem(languageKey, saved);
    if (savedImages === null) localStorage.removeItem(imagePreference);
    else localStorage.setItem(imagePreference, savedImages);
    frame.remove();
  }
}

export async function run({ workerSrc } = {}) {
  const { extractPDF, extractAttachments, safeName } = await import('../extract.js');
  const { getDocument, GlobalWorkerOptions, ImageKind, OPS } = await import('../vendor/pdfjs/pdf.mjs');
  if (workerSrc) GlobalWorkerOptions.workerSrc = workerSrc;
  const log = [];
  const assert = (condition, text) => { if (!condition) throw new Error(text); };
  const { initOffline } = await import('../install.js');
  const { t } = await import('../i18n.js');
  function installed(cacheReady) {
    const active = { postMessage(message, [reply]) {
      assert(message === 'check-offline', 'Verify the active worker cache');
      reply.postMessage(cacheReady);
    } };
    return { serviceWorker: { register: async () => ({ active }), ready: Promise.resolve({ active }) } };
  }
  for (const [browser, expected] of [
    [{}, 'offlineUnsupported'],
    [{ get serviceWorker() { throw new DOMException('Site data blocked', 'SecurityError'); } }, 'offlineFailed'],
    [{ serviceWorker: { register: async () => { throw new Error('Registration denied'); } } }, 'offlineFailed'],
    [installed(false), 'offlineFailed'],
    [installed(true), 'offlineReady'],
  ]) {
    const availability = document.createElement('span');
    availability.innerHTML = '<svg hidden></svg><span id="offline"></span>';
    await initOffline(availability, browser);
    assert(availability.textContent === t(expected) &&
      availability.querySelector('svg').hasAttribute('hidden') === (expected !== 'offlineReady'),
      `Unexpected offline status, expected ${expected}`);
  }
  log.push('OK: offline readiness, unsupported and blocked service workers');

  const read = data => extractPDF(new Blob([data]));
  const pdfFile = new Blob([fixture({ pageSize: 512 * 1024 })]);
  let bytesRead = 0;
  const source = {
    size: pdfFile.size,
    slice(begin, end) {
      bytesRead += end - begin;
      return pdfFile.slice(begin, end);
    },
  };
  const scanned = await extractPDF(source);
  assert(!scanned.incomplete && scanned.files.length === 3 && bytesRead > 0 && bytesRead < pdfFile.size / 2,
    'Read the PDF directory and attachments without loading the entire page content');
  source.slice = () => { throw new DOMException('File removed', 'NotFoundError'); };
  assert(await extractPDF(source).then(() => false, error => error.name === 'NotFoundError'),
    'A failed range read must end the scan and preserve the file error');
  const scan = new AbortController();
  source.slice = (begin, end) => { scan.abort(); return pdfFile.slice(begin, end); };
  assert(await extractPDF(source, { signal: scan.signal }).then(() => false, error => error.name === 'AbortError'),
    'Cancellation during a file read must stop the scan');
  log.push('OK: on-demand PDF reads, file errors and cancellation');

  const mixed = await extractPDF(new Blob([imageFixture()]), { includeImages: true });
  assert(!mixed.incomplete && mixed.images.map(image => image.file.name).join() ===
    'page-1-image-1 (2).png,page-2-image-1.png,page-2-image-2.png',
    'Export each image reference once and reserve attachment names first');
  assert(mixed.files.length === 2 && mixed.files[0].name === 'page-1-image-1.png' && await mixed.files[0].text() === 'original',
    'Keep attached PNGs untouched');
  const colors = { r: '255,0,0', b: '0,0,255', g: '0,255,0', w: '255,255,255', k: '0,0,0' };
  const expectedPixels = ['rb', 'wkwkwk', 'g'];
  for (const [i, { file, width, height }] of mixed.images.entries()) {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    URL.revokeObjectURL(img.src);
    assert(file.type === 'image/png' && img.naturalWidth === width && img.naturalHeight === height, 'Valid PNG dimensions');
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    assert(String(pixels) === Array.from(expectedPixels[i], color => colors[color] + ',255').join(), 'Incorrect image pixels: ' + file.name);
  }
  const missingImage = await extractAttachments({
    numPages: 1, getAttachments: () => null,
    getPage: () => ({
      pageNumber: 1, cleanup() {},
      getAnnotations: () => [{ file: { filename: 'ok.txt', content: new Uint8Array([42]) } }],
      getOperatorList: () => ({
        fnArray: [OPS.paintImageXObject, OPS.paintImageXObject], argsArray: [['bad'], ['g_ok']],
      }),
      objs: { get: (id, done) => done(null) },
      commonObjs: { get: (id, done) => done({ width: 1, height: 1, kind: ImageKind.RGB_24BPP, data: new Uint8Array([1, 2, 3]) }) },
    }),
  }, undefined, true);
  assert(missingImage.incomplete && missingImage.images.length === 1 && await missingImage.files[0].text() === '*',
    'A failed image decode should warn and preserve readable images and attachments');
  log.push('OK: RGB, packed monochrome and inline PNGs, repeated references and attachment name conflicts');

  const task = getDocument({ data: fixture() });
  try {
    const pdf = await task.promise;
    for (const id of ['one', 'two']) {
      const bytes = await pdf.getAttachmentContent(id);
      assert(bytes.length && bytes.buffer.byteLength === bytes.length,
        'The worker must send only attachment bytes and keep the PDF usable');
    }
  } finally {
    await task.destroy();
  }
  log.push('OK: attachment buffers exclude unrelated PDF data');

  const { files, incomplete } = await read(fixture({ firstId: '' }));
  assert(!incomplete, 'An empty name-tree key is valid');
  assert(files.length === 3, 'Must find catalog + page attachments and remove repeated references');
  assert(files[0].name === 'same.txt' && files[1].name === 'same (2).txt', 'Keep different files with the same name');
  assert(await files[0].text() === 'first attachment\n', 'First file bytes changed');
  assert(await files[1].text() === 'second attachment\n', 'Second file bytes changed');
  assert(files[0].type === 'text/plain', 'Expected text/plain MIME');
  assert(files[2].name === 'данные.bin', 'Cyrillic filename changed');
  assert(String(new Uint8Array(await files[2].arrayBuffer())) === '0,255,1,128,10', 'Binary payload changed');
  log.push('OK: catalog + page attachments, duplicate references, same names, Cyrillic, exact binary bytes');
  const { makeZip } = await import('../zip.js');
  const controller = new AbortController();
  // Early AbortSignal implementations only expose the aborted flag.
  Object.defineProperties(controller.signal, {
    throwIfAborted: { value: undefined },
    reason: { value: undefined },
  });
  const archive = await makeZip(files, controller.signal);
  assert(archive.size > 0 && archive.type === 'application/zip', 'ZIP creation on older browsers');
  const pending = makeZip(files, controller.signal);
  controller.abort();
  assert(await pending.then(() => false, error => error.name === 'AbortError'), 'Cancel an in-progress ZIP');
  log.push('OK: ZIP creation and cancellation without throwIfAborted');
  const identical = await read(fixture({ second: 'first attachment\n' }));
  assert(identical.files.length === 2, 'Merge equal bytes under different IDs');
  const different = await read(fixture({ second: 'FIRST attachment\n' }));
  assert(different.files.length === 3, 'Keep different bytes of the same length');
  const empty = await read(fixture({ empty: true }));
  assert(!empty.incomplete && empty.files.length === 0, 'Empty PDF must return no attachments');
  log.push('OK: document without attachments');
  const partial = await read(fixture({ broken: true }));
  assert(partial.incomplete && partial.files.length === 2 && await partial.files[0].text() === 'second attachment\n',
    'Bad reference must warn and keep healthy attachments');
  const pageProgress = [];
  const damagedPage = await extractAttachments({
    getAttachments: () => null, numPages: 2,
    getPage(number) {
      if (number === 1) throw new Error('Bad page');
      return { getAnnotations: () => [{ file: { filename: 'blank', content: new Uint8Array() } }], cleanup() {} };
    },
  }, page => pageProgress.push(page));
  assert(damagedPage.incomplete && damagedPage.files[0].size === 0 && String(pageProgress) === '1,2',
    'Continue past a broken page and preserve zero-byte attachments');
  let failed = false;
  try { await read(new TextEncoder().encode('not a PDF')); } catch { failed = true; }
  assert(failed, 'Invalid document must produce an error, not an empty result');
  log.push('OK: partial recovery, page progress, invalid PDF');
  assert(safeName('../../secret.txt') === 'secret.txt' && safeName('..') === 'attachment' &&
    safeName('..\\a\u202eb:c.txt. ') === 'ab_c.txt', 'Unsafe filename');
  log.push('OK: filenames cannot contain paths');
  return log;
}
