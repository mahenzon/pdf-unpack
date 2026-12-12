import { initLanguage, localize } from './i18n.js';
import { openPDF, extractAttachments, PasswordResponses } from './extract.js';

initLanguage();

const $ = id => document.getElementById(id);
const input = $('pdf'), clear = $('clear'), status = $('status');
const dialog = $('password-dialog');
let activeTask = null, generation = 0;
let urls = [];

function message(key, error = false, params = {}) {
  localize(status, key, params);
  status.classList.toggle('error', error);
}
function clearResults() {
  $('files').replaceChildren();
  $('results').hidden = true;
  urls.forEach(url => URL.revokeObjectURL(url));
  urls = [];
}
function busy(value) {
  input.disabled = value;
  clear.hidden = !input.files.length;
  localize(clear, value ? 'cancel' : 'clear');
  $('progress').hidden = !value;
}
function reset() {
  generation++;
  const task = activeTask;
  activeTask = null;
  if (task) void task.destroy().catch(() => {});
  if (dialog.open) dialog.close('cancel');
  $('password').value = '';
  input.value = '';
  clearResults();
  localize($('file-info'), 'fileHint');
  message('blank');
  busy(false);
}

clear.addEventListener('click', reset);

function showFiles(files) {
  $('results').hidden = files.length === 0;
  for (const file of files) {
    const item = document.createElement('li');
    item.className = 'attachment';
    const title = document.createElement('h3');
    title.className = 'filename';
    title.textContent = file.name;
    const meta = document.createElement('p');
    meta.className = 'metadata';
    localize(meta, 'fileMeta', { bytes: file.size, type: file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : '' });
    const actions = document.createElement('div');
    actions.className = 'actions';
    const share = document.createElement('button');
    share.className = 'share';
    localize(share, 'share');
    localize(share, 'shareFile', { name: file.name }, 'aria-label');
    share.disabled = !(navigator.share && navigator.canShare?.({ files: [file] }));
    share.addEventListener('click', async () => {
      share.disabled = true;
      let denied = false;
      try {
        await navigator.share({ files: [file] });
      } catch (error) {
        // canShare() can succeed even when Android Chrome rejects the file type.
        denied = error.name === 'NotAllowedError';
        if (error.name !== 'AbortError') message('shareFailed', true);
      } finally {
        share.disabled = denied;
      }
    });
    const download = document.createElement('a');
    download.className = 'download';
    localize(download, 'download');
    download.download = file.name;
    download.href = URL.createObjectURL(file);
    urls.push(download.href);
    localize(download, 'downloadFile', { name: file.name }, 'aria-label');
    actions.append(share, download);
    item.append(title, meta, actions);
    if (share.disabled) {
      const hint = document.createElement('p');
      hint.className = 'metadata';
      localize(hint, 'downloadHint');
      item.append(hint);
    }
    $('files').append(item);
  }
}

input.addEventListener('change', async () => {
  const file = input.files[0];
  clearResults();
  message('blank');
  localize($('file-info'), file ? 'fileInfo' : 'choosePDF', file ? { name: file.name, bytes: file.size } : {});
  busy(false);
  if (!file) return;
  const run = ++generation;
  busy(true);
  $('progress').removeAttribute('value');
  message('opening');
  let task;
  try {
    // ponytail: whole PDFs live in memory; revisit this limit after testing larger files on iPhone.
    if (file.size > 100 * 1024 ** 2) throw Object.assign(new Error('PDF exceeds 100 MB'), { code: 'tooLarge' });
    const data = new Uint8Array(await file.arrayBuffer());
    if (run !== generation) return;
    task = activeTask = openPDF(data);
    task.onPassword = (reply, reason) => {
      if (run !== generation) return;
      $('password').value = '';
      localize($('password-message'), reason === PasswordResponses.INCORRECT_PASSWORD ? 'passwordIncorrect' : 'passwordPrompt');
      dialog.returnValue = '';
      dialog.onclose = () => {
        const password = $('password').value;
        $('password').value = '';
        if (run !== generation) return;
        if (dialog.returnValue === 'open') reply(password);
        else reset();
      };
      dialog.showModal();
      $('password').focus();
    };
    const pdf = await task.promise;
    const { files, incomplete } = await extractAttachments(pdf, (page, total) => {
      if (run !== generation) return;
      $('progress').max = total;
      $('progress').value = page;
      message('progress', false, { page, total });
    });
    if (run !== generation) return;
    showFiles(files);
    if (incomplete) message(files.length ? 'partial' : 'attachmentUnreadable', true, { count: files.length });
    else message(files.length ? 'found' : 'empty', false, { count: files.length });
  } catch (error) {
    if (run !== generation) return;
    const known = ['InvalidPDFException', 'PasswordException', 'UnknownErrorException'];
    const codes = ['tooLarge', 'attachmentUnreadable'];
    message(known.includes(error.name) ? error.name : codes.includes(error.code) ? error.code : 'extractFailed', true);
  } finally {
    if (task && !task.destroyed) await task.destroy().catch(() => {});
    if (run === generation) {
      activeTask = null;
      busy(false);
    }
  }
});

if ('serviceWorker' in navigator) {
  const offlineFailed = () => {
    localize($('offline'), 'offlineFailed');
  };
  navigator.serviceWorker.register('./sw.js').then(registration => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) offlineFailed();
    });
    return navigator.serviceWorker.ready;
  }).then(() => {
    localize($('offline'), 'offlineReady');
  }).catch(offlineFailed);
} else {
  localize($('offline'), 'offlineUnsupported');
}
