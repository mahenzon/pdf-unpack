import { initLanguage, localize } from './i18n.js';
import { makeZip } from './zip.js';
import { initInstall } from './install.js';

initLanguage();
initInstall();

const $ = id => document.getElementById(id);
const input = $('pdf'), clear = $('clear'), status = $('status');
const dialog = $('password-dialog'), password = $('password');
const progress = $('progress'), picker = $('picker');
const choose = $('choose');
const results = $('results');
const includeImages = $('include-images');
const imagePreference = 'pdf-unpack-include-images';
let selectedFile, controller;

try { includeImages.checked = localStorage.getItem(imagePreference) === 'true'; } catch { /* Storage may be unavailable. */ }

const mobile = matchMedia('(max-width: 640px), (pointer: coarse) and (hover: none)');
const options = $('options-dialog');
const language = document.querySelector('.language');
const footer = document.querySelector('footer');

function placeImageOption() {
  if (mobile.matches) choose.before($('image-option'));
  else picker.append($('image-option'));
}

// Keep one set of controls and their state across rotation and window resizing.
function layout() {
  $('more').hidden = !mobile.matches;
  if (mobile.matches) {
    $('brand-name').append($('availability'));
    options.append(language, footer);
    choose.removeAttribute('aria-describedby');
  } else {
    if (options.open) options.close();
    $('install').before(language);
    footer.prepend($('availability'));
    $('workspace').after(footer);
    choose.setAttribute('aria-describedby', 'file-hint');
  }
  if (!selectedFile) placeImageOption();
}

layout();
mobile.addEventListener('change', layout);
$('more').addEventListener('click', () => options.showModal());
for (const sheet of [options, $('install-dialog')]) {
  sheet.addEventListener('click', event => {
    if (event.target !== sheet) return;
    const { left, right, top, bottom } = sheet.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) sheet.close();
  });
}

function message(key, error = false, params = {}) {
  localize(status, key, params);
  status.classList.toggle('error', error);
  // On success the group headings already display the counts.
  status.classList.toggle('visually-hidden', !error && !results.hidden);
}

function clearResults() {
  controller?.abort();
  for (const link of results.querySelectorAll('a[href]')) URL.revokeObjectURL(link.href);
  for (const group of results.querySelectorAll('section')) {
    const archive = group.querySelector('.archive');
    archive.removeAttribute('href');
    archive.removeAttribute('download');
    archive.hidden = true;
    group.querySelector('ul').replaceChildren();
    group.hidden = true;
  }
  results.hidden = true;
  localize($('drop-error'), 'blank');
}

function setBusy(value) {
  input.disabled = value;
  choose.disabled = value;
  includeImages.disabled = value;
  picker.hidden = value;
  progress.hidden = !value;
  localize(clear, value ? 'cancel' : 'clear');
}

function reset() {
  clearResults();
  if (dialog.open) dialog.close('cancel');
  password.value = '';
  selectedFile = null;
  placeImageOption();
  $('workspace').classList.remove('compact');
  $('intro').hidden = false;
  $('selection').hidden = true;
  $('file-name').textContent = '';
  localize($('file-size'), 'blank');
  localize($('pick-label'), 'choosePDF');
  message('blank');
  setBusy(false);
  choose.focus();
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

async function prepareArchive(archive, files, name, signal) {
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

function showGroup(group, entries, zipName, signal) {
  if (!entries.length) return;
  localize(group.querySelector('h2'), group.id, { count: entries.length });
  const list = group.querySelector('ul');
  for (const { file, thumbnail, width, height } of entries) {
    const item = $('attachment').content.firstElementChild.cloneNode(true);
    item.querySelector('.filename').textContent = file.name;
    const icon = item.querySelector('.file-icon');
    const metadata = item.querySelector('.metadata');
    if (thumbnail) {
      const preview = new Image();
      preview.src = thumbnail;
      preview.alt = '';
      preview.className = 'thumbnail';
      icon.replaceWith(preview);
      localize(metadata, 'imageMeta', { bytes: file.size, width, height });
    } else {
      const type = file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : '';
      const shortType = /^[A-Z0-9]{1,4}$/.test(type);
      if (shortType) icon.dataset.type = type;
      localize(metadata, shortType ? 'size' : 'fileMeta', { bytes: file.size, type });
    }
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
    list.append(item);
  }
  group.hidden = false;
  results.hidden = false;
  if (entries.length > 1) {
    void prepareArchive(group.querySelector('.archive'), entries.map(entry => entry.file), zipName, signal);
  }
}

async function extract(file) {
  clearResults();
  controller = new AbortController();
  const { signal } = controller;
  selectedFile = file;
  const withImages = includeImages.checked;
  $('workspace').classList.add('compact');
  $('intro').hidden = true;
  $('selection').hidden = false;
  $('file-name').textContent = file.name;
  localize($('file-size'), 'size', { bytes: file.size });
  localize($('pick-label'), 'another');
  if (choose.matches(':focus-visible') || includeImages.matches(':focus-visible')) clear.focus();
  progress.before($('image-option'));
  setBusy(true);
  progress.removeAttribute('value');
  message('opening');
  try {
    if (!file.size) return message('emptyFile', true);
    // Keep installation, language and recovery available if PDF.js cannot load.
    const engine = await import('./extract.js').catch(() => null);
    if (signal.aborted) return;
    if (!engine) return message('engineFailed', true);
    const { extractPDF, safeName, PasswordResponses } = engine;
    const onPassword = (reply, reason) => {
      if (signal.aborted) return;
      password.value = '';
      localize($('password-message'), reason === PasswordResponses.INCORRECT_PASSWORD ? 'passwordIncorrect' : 'passwordPrompt');
      dialog.returnValue = '';
      dialog.onclose = () => {
        if (signal.aborted) return;
        const value = password.value;
        password.value = '';
        if (dialog.returnValue === 'open') reply(value);
        else reset();
      };
      dialog.showModal();
      password.focus();
    };
    const onProgress = (page, total) => {
      if (signal.aborted) return;
      progress.max = total;
      progress.value = page;
      if (page === 1 || page % Math.ceil(total / 20) === 0) message('progress', false, { page, total });
    };
    const { files, images, incomplete } = await extractPDF(file, {
      signal, onPassword, onProgress, includeImages: withImages,
    });
    if (signal.aborted) return;
    const base = safeName(file.name.replace(/\.pdf$/i, ''));
    showGroup($('attachments'), files.map(file => ({ file })), base + (images.length ? '-attachments.zip' : '.zip'), signal);
    showGroup($('images'), images, base + '-images.zip', signal);
    const count = files.length + images.length;
    if (incomplete) message(count ? 'partial' : 'attachmentUnreadable', true, { count });
    else if (!count) message(withImages ? 'emptyWithImages' : 'empty');
    else if (files.length && images.length) message('foundWithImages', false, { attachments: files.length, images: images.length });
    else message(files.length ? 'attachments' : 'images', false, { count });
  } catch (error) {
    if (signal.aborted) return;
    const known = ['InvalidPDFException', 'PasswordException', 'UnknownErrorException', 'NotReadableError', 'NotFoundError'];
    message(known.includes(error.name) ? error.name : 'extractFailed', true);
  } finally {
    if (!signal.aborted) setBusy(false);
  }
}

// Mobile browsers can move a click onto a nearby control. Use the original
// touch point for these two actions, leaving keyboard and label clicks intact.
const imageLabel = includeImages.labels[0];
let touchStart;
document.addEventListener('pointerdown', event => {
  touchStart = event.pointerType === 'touch' ? document.elementFromPoint(event.clientX, event.clientY) : null;
});

function tapped(event, ...targets) {
  return !event.detail || !touchStart || targets.some(target => target.contains(touchStart));
}

clear.addEventListener('click', reset);
choose.addEventListener('click', event => {
  if (tapped(event, choose)) input.click();
});
for (const control of [includeImages, imageLabel]) {
  control.addEventListener('click', event => {
    if (!tapped(event, includeImages, imageLabel)) event.preventDefault();
  });
}
includeImages.addEventListener('change', () => {
  try { localStorage.setItem(imagePreference, String(includeImages.checked)); } catch { /* Keep the choice for this visit. */ }
  if (selectedFile && !input.disabled) void extract(selectedFile);
});
input.addEventListener('change', () => {
  const file = input.files[0];
  // Allow choosing the same PDF again, even after a failed attempt.
  input.value = '';
  if (file && !input.disabled) void extract(file);
});
setBusy(false);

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
