// Small, real PDF fixtures: no test framework or fixture-generation dependencies.
export function fixture({ empty = false, broken = false } = {}) {
  const unicode = value => '<FEFF' + Array.from(value, c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
  const stream = value => `<< /Type /EmbeddedFile /Length ${value.length} >>\nstream\n${value}\nendstream`;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${empty ? '' : '/Names << /EmbeddedFiles << /Names [(one) 4 0 R (two) 6 0 R] >> >>'} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] ${empty ? '' : '/Annots [8 0 R 11 0 R]'} >>`,
    `<< /Type /Filespec /F (same.txt) /EF << /F ${broken ? '99' : '5'} 0 R >> >>`,
    stream('first attachment\n'),
    '<< /Type /Filespec /F (same.txt) /EF << /F 7 0 R >> >>',
    stream('second attachment\n'),
    '<< /Type /Annot /Subtype /FileAttachment /Rect [0 0 20 20] /FS 9 0 R >>',
    `<< /Type /Filespec /F (binary.bin) /UF ${unicode('данные.bin')} /EF << /F 10 0 R >> >>`,
    stream('\x00\xff\x01\x80\x0a'),
    '<< /Type /Annot /Subtype /FileAttachment /Rect [30 0 50 20] /FS 4 0 R >>',
  ];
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
  localStorage.removeItem(languageKey);
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.src = '../';
  try {
    await new Promise(resolve => { frame.onload = resolve; document.body.append(frame); });
    const doc = frame.contentDocument;
    let shareError = null, sharedFile;
    Object.defineProperties(frame.contentWindow.navigator, {
      canShare: { configurable: true, value: () => true },
      share: { configurable: true, value: async ({ files }) => {
        sharedFile = files[0];
        if (shareError) throw new DOMException('Test share failure', shareError);
      } },
    });
    assert(doc.documentElement.lang === preferredLanguage(null, navigator.language), 'Initial language must match browser');
    const select = doc.getElementById('language');
    const changeLanguage = language => { select.value = language; select.dispatchEvent(new Event('change')); };
    changeLanguage('en');
    assert(doc.title === 'PDF Unpack', 'English page title');
    const input = doc.getElementById('pdf');
    for (const empty of [false, true]) {
      const transfer = new DataTransfer();
      transfer.items.add(new File([fixture({ empty })], 'test.pdf', { type: 'application/pdf' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
      if (!input.disabled) throw new Error('File selection must start extraction immediately');
      changeLanguage('ru');
      assert(doc.getElementById('status').textContent === 'Открываю PDF…' && input.disabled, 'Switch language during extraction');
      const deadline = Date.now() + 10000;
      while (input.disabled && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      const expected = empty ? 'В этом PDF нет вложенных файлов.' : 'Найдено вложений: 3';
      if (doc.getElementById('status').textContent !== expected || doc.querySelectorAll('.attachment').length !== (empty ? 0 : 3)) {
        throw new Error('Selection must automatically show attachments and replace previous results');
      }
      const link = doc.querySelector('.download');
      const href = link?.href;
      changeLanguage('en');
      assert(doc.getElementById('status').textContent === (empty ? 'This PDF has no attached files.' : 'Attachments found: 3'), `Translate existing results: ${doc.getElementById('status').textContent}`);
      if (link) {
        assert(link.textContent === 'Download' && link.href === href, 'Switch preserves download URL');
        assert(link.getAttribute('aria-label') === 'Download same.txt', 'Translate accessible download label');
        assert(doc.querySelector('.metadata').textContent === '17 B · TXT', 'Translate file size');
        const share = doc.querySelector('.share');
        assert([...doc.querySelectorAll('.share')].every(button => button.textContent === 'Open in…'), 'All file types must use Open in…');
        assert(share.getAttribute('aria-label') === 'Open same.txt in another app', 'Accessible open label');
        const initialStatus = doc.getElementById('status').textContent;
        for (const error of [null, 'AbortError', 'DataError', 'NotAllowedError']) {
          shareError = error;
          share.click();
          await new Promise(resolve => setTimeout(resolve, 0));
          assert(sharedFile.name === 'same.txt' && await sharedFile.text() === 'first attachment\n', 'Share must receive the original file');
          assert(share.disabled === (error === 'NotAllowedError'), 'Browser denial must disable Share; cancellation/transient errors must allow retry');
          assert(link.href === href && !doc.getElementById('results').hidden, 'Share failure must preserve Download and extracted files');
          if (!error || error === 'AbortError') assert(doc.getElementById('status').textContent === initialStatus, 'Sharing or cancelling must not show an error');
          else assert(doc.getElementById('status').textContent.includes('Download'), 'Share failure must explain the download fallback');
        }
      }
    }
    doc.getElementById('clear').click();
    if (input.value || doc.getElementById('status').textContent) throw new Error('Clear must reset selection');
    changeLanguage('ru');
    assert(localStorage.getItem(languageKey) === 'ru', 'Remember explicit language');
    await new Promise(resolve => { frame.onload = resolve; frame.contentWindow.location.reload(); });
    assert(frame.contentDocument.documentElement.lang === 'ru' && frame.contentDocument.getElementById('language').value === 'ru', 'Restore language after reload');
    return 'OK: language, selection, clear; Open in…, cancellation, rejection, and download fallback';
  } finally {
    if (saved === null) localStorage.removeItem(languageKey);
    else localStorage.setItem(languageKey, saved);
    frame.remove();
  }
}

export async function run({ workerSrc } = {}) {
  const { openPDF, extractAttachments, safeName } = await import('../extract.js');
  if (workerSrc) {
    const { GlobalWorkerOptions } = await import('../vendor/pdfjs/pdf.mjs');
    GlobalWorkerOptions.workerSrc = workerSrc;
  }
  const log = [];
  const assert = (condition, text) => { if (!condition) throw new Error(text); };
  async function read(data) {
    const task = openPDF(data);
    try { return await extractAttachments(await task.promise); }
    finally { await task.destroy(); }
  }
  const files = await read(fixture());
  assert(files.length === 3, 'Must find catalog + page attachments and remove repeated references');
  assert(files[0].name === 'same.txt' && files[1].name === 'same.txt', 'Keep different files with the same name');
  assert(await files[0].text() === 'first attachment\n', 'First file bytes changed');
  assert(await files[1].text() === 'second attachment\n', 'Second file bytes changed');
  assert(files[0].type === 'text/plain', 'Expected text/plain MIME');
  assert(files[2].name === 'данные.bin', 'Cyrillic filename changed');
  assert(String(new Uint8Array(await files[2].arrayBuffer())) === '0,255,1,128,10', 'Binary payload changed');
  log.push('OK: catalog + page attachments, duplicate references, same names, Cyrillic, exact binary bytes');
  assert((await read(fixture({ empty: true }))).length === 0, 'Empty PDF must return no attachments');
  log.push('OK: document without attachments');
  for (const data of [fixture({ broken: true }), new TextEncoder().encode('not a PDF')]) {
    let failed = false;
    try { await read(data); } catch { failed = true; }
    assert(failed, 'Corrupt document must produce an error, not an empty result');
  }
  log.push('OK: corrupt attachment and invalid PDF report an error');
  assert(safeName('../../secret.txt') === 'secret.txt' && safeName('..') === 'attachment', 'Unsafe filename');
  log.push('OK: filenames cannot contain paths');
  return log;
}
