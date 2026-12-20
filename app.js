import { initLanguage, localize } from './i18n.js';
import { makeZip } from './zip.js';
import { initInstall } from './install.js';

initLanguage();
initInstall();

const $ = id => document.getElementById(id);
const input = $('pdf'), clear = $('clear'), status = $('status');
const dialog = $('password-dialog'), password = $('password');
const progress = $('progress'), picker = $('picker');
const archive = $('archive');
let activeTask = null, generation = 0, archiveTask;

function message(key, error = false, params = {}) {
  localize(status, key, params);
  status.classList.toggle('error', error);
}

function clearResults() {
  archiveTask?.abort();
  if (archive.href) URL.revokeObjectURL(archive.href);
  archive.removeAttribute('href');
  archive.removeAttribute('download');
  archive.hidden = true;
  for (const link of $('files').querySelectorAll('a')) URL.revokeObjectURL(link.href);
  $('files').replaceChildren();
  $('results').hidden = true;
  $('empty-hint').hidden = true;
  localize($('drop-error'), 'blank');
}

function setBusy(value) {
  input.disabled = value;
  picker.hidden = value;
  progress.hidden = !value;
  localize(clear, value ? 'cancel' : 'clear');
}

function reset() {
  generation++;
  const task = activeTask;
  activeTask = null;
  if (task && !task.destroyed) void task.destroy().catch(() => {});
  if (dialog.open) dialog.close('cancel');
  password.value = '';
  clearResults();
  $('workspace').classList.remove('compact');
  $('intro').hidden = false;
  $('selection').hidden = true;
  $('file-name').textContent = '';
  localize($('file-size'), 'blank');
  localize($('pick-label'), 'choosePDF');
  message('blank');
  setBusy(false);
  input.focus();
}

const shareApp = $('share-app');
const appLink = $('app-link');
const appShareStatus = $('app-share-status');
let copiedTimer;

async function shareAppLink() {
  // Share the public URL even from a local preview or a launch URL with parameters.
  const url = document.querySelector('link[rel="canonical"]').href;
  clearTimeout(copiedTimer);
  appLink.hidden = true;
  localize(appShareStatus, 'blank');
  try {
    if (navigator.share && navigator.canShare?.({ url }) !== false) {
      await navigator.share({ url });
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(url);
    localize(appShareStatus, 'linkCopied');
    copiedTimer = setTimeout(() => localize(appShareStatus, 'blank'), 3000);
  } catch {
    localize(appShareStatus, 'copyLink');
    appLink.value = url;
    appLink.hidden = false;
    appLink.focus();
    appLink.select();
  }
}

shareApp.addEventListener('click', async () => {
  shareApp.disabled = true;
  try {
    await shareAppLink();
  } finally {
    shareApp.disabled = false;
  }
});

function canShare(file) {
  try {
    return Boolean(navigator.share && navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

async function prepareArchive(files, name) {
  archiveTask = new AbortController();
  const { signal } = archiveTask;
  archive.hidden = false;
  localize(archive.querySelector('span'), 'preparingZip');
  try {
    const zip = await makeZip(files, signal);
    if (signal.aborted) return;
    archive.download = name;
    archive.href = URL.createObjectURL(zip);
    localize(archive.querySelector('span'), 'downloadAll');
  } catch {
    // Individual downloads remain usable if this device cannot build the archive.
    if (!signal.aborted) archive.hidden = true;
  }
}

function showFiles(files) {
  for (const file of files) {
    const item = $('attachment').content.firstElementChild.cloneNode(true);
    item.querySelector('.filename').textContent = file.name;
    const type = file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : '';
    const shortType = /^[A-Z0-9]{1,4}$/.test(type);
    if (shortType) item.querySelector('.file-icon').dataset.type = type;
    localize(item.querySelector('.metadata'), shortType ? 'size' : 'fileMeta', { bytes: file.size, type });
    const download = item.querySelector('.download');
    download.download = file.name;
    download.href = URL.createObjectURL(file);
    localize(download.querySelector('span'), 'download');
    localize(download, 'downloadFile', { name: file.name }, 'aria-label');

    const share = item.querySelector('.share');
    const hint = item.querySelector('.share-error');
    share.hidden = !canShare(file);
    localize(share.querySelector('span'), 'share');
    localize(share, 'shareFile', { name: file.name }, 'aria-label');
    share.addEventListener('click', async () => {
      share.disabled = true;
      localize(hint, 'blank');
      try {
        await navigator.share({ files: [file] });
      } catch (error) {
        // Android may report canShare() but refuse this extension at share time.
        if (error.name === 'NotAllowedError') share.hidden = true;
        if (error.name !== 'AbortError') localize(hint, 'shareFailed');
      } finally {
        share.disabled = share.hidden;
      }
    });
    $('files').append(item);
  }
  $('results').hidden = files.length === 0;
}

async function extract(file) {
  const run = ++generation;
  clearResults();
  $('workspace').classList.add('compact');
  $('intro').hidden = true;
  $('selection').hidden = false;
  $('file-name').textContent = file.name;
  localize($('file-size'), 'size', { bytes: file.size });
  localize($('pick-label'), 'another');
  if (input.matches(':focus-visible')) clear.focus();
  setBusy(true);
  progress.removeAttribute('value');
  message('opening');
  let task;
  try {
    if (!file.size) return message('emptyFile', true);
    if (file.size > 100 * 1024 ** 2) return message('tooLarge', true);
    // Keep installation, language and recovery available if PDF.js cannot load.
    const engine = await import('./extract.js').catch(() => null);
    if (run !== generation) return;
    if (!engine) return message('engineFailed', true);
    const { openPDF, extractAttachments, safeName, PasswordResponses } = engine;
    const data = new Uint8Array(await file.arrayBuffer());
    if (run !== generation) return;
    task = activeTask = openPDF(data);
    task.onPassword = (reply, reason) => {
      if (run !== generation) return;
      password.value = '';
      localize($('password-message'), reason === PasswordResponses.INCORRECT_PASSWORD ? 'passwordIncorrect' : 'passwordPrompt');
      dialog.returnValue = '';
      dialog.onclose = () => {
        if (run !== generation) return;
        const value = password.value;
        password.value = '';
        if (dialog.returnValue === 'open') reply(value);
        else reset();
      };
      dialog.showModal();
      password.focus();
    };
    const pdf = await task.promise;
    if (run !== generation) return;
    const { files, incomplete } = await extractAttachments(pdf, (page, total) => {
      if (run !== generation) return;
      progress.max = total;
      progress.value = page;
      if (page === 1 || page % Math.ceil(total / 20) === 0) message('progress', false, { page, total });
    });
    if (run !== generation) return;
    showFiles(files);
    $('empty-hint').hidden = incomplete || files.length !== 0;
    if (files.length > 1) void prepareArchive(files, safeName(file.name.replace(/\.pdf$/i, '')) + '.zip');
    if (incomplete) message(files.length ? 'partial' : 'attachmentUnreadable', true, { count: files.length });
    else message(files.length ? 'found' : 'empty', false, { count: files.length });
  } catch (error) {
    if (run !== generation) return;
    const known = ['InvalidPDFException', 'PasswordException', 'UnknownErrorException', 'NotReadableError', 'NotFoundError'];
    message(known.includes(error.name) ? error.name : 'extractFailed', true);
  } finally {
    if (run === generation) {
      activeTask = null;
      setBusy(false);
    }
    if (task && !task.destroyed) await task.destroy().catch(() => {});
  }
}

clear.addEventListener('click', reset);
input.addEventListener('change', () => {
  const file = input.files[0];
  // Allow choosing the same PDF again, even after a failed attempt.
  input.value = '';
  if (file && !input.disabled) void extract(file);
});
input.disabled = false;

window.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = input.disabled ? 'none' : 'copy';
  picker.classList.toggle('dragging', !input.disabled);
});
window.addEventListener('dragleave', event => {
  if (!event.relatedTarget) picker.classList.remove('dragging');
});
window.addEventListener('drop', event => {
  event.preventDefault();
  picker.classList.remove('dragging');
  if (input.disabled) return;
  const files = event.dataTransfer.files;
  if (files.length === 1) void extract(files[0]);
  else localize($('drop-error'), 'onePDF');
});
