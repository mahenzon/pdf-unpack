import { localize } from './i18n.js';

export function initInstall() {
  const button = document.getElementById('install');
  const dialog = document.getElementById('install-dialog');
  const standalone = matchMedia('(display-mode: standalone)');
  const offline = document.getElementById('offline');
  let prompt;

  if (/Android/i.test(navigator.userAgent)) {
    document.getElementById('platforms').prepend(document.getElementById('android'));
  }
  if (window.isSecureContext && !navigator.standalone && !standalone.matches) {
    button.hidden = false;
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      prompt = event;
    });
    window.addEventListener('appinstalled', () => {
      prompt = null;
      button.hidden = true;
      if (dialog.open) dialog.close();
    });
    button.addEventListener('click', async () => {
      // Only Chromium exposes a one-use native prompt. Safari requires the Share menu.
      if (prompt) {
        const current = prompt;
        prompt = null;
        try {
          await current.prompt();
          return;
        } catch { /* The browser may have withdrawn the prompt. */ }
      }
      dialog.showModal();
    });
  }

  if (!('serviceWorker' in navigator)) {
    localize(offline, 'offlineUnsupported');
    return;
  }
  const offlineFailed = () => localize(offline, 'offlineFailed');
  navigator.serviceWorker.register('./sw.js').then(registration => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) offlineFailed();
    });
    return navigator.serviceWorker.ready;
  }).then(() => {
    localize(offline, 'offlineReady');
    document.querySelector('#availability svg').removeAttribute('hidden');
  }).catch(offlineFailed);
}
