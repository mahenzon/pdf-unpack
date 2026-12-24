import { localize } from './i18n.js';

export function initInstall() {
  const button = document.getElementById('install');
  const dialog = document.getElementById('install-dialog');
  const standalone = matchMedia('(display-mode: standalone)');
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

  void initOffline(document.getElementById('availability'), navigator);
}

async function checkOffline(worker) {
  const { port1, port2 } = new MessageChannel();
  let timeout;
  try {
    return await new Promise(resolve => {
      // An older worker may still be active while an update waits for open tabs.
      timeout = setTimeout(() => resolve(false), 30000);
      port1.onmessage = event => resolve(event.data === true);
      worker.postMessage('check-offline', [port2]);
    });
  } finally {
    clearTimeout(timeout);
    port1.close();
  }
}

export async function initOffline(availability, browser) {
  const offline = availability.querySelector('#offline');
  const offlineFailed = () => localize(offline, 'offlineFailed');
  try {
    // Blocking site data can make the getter itself throw before register() runs.
    const serviceWorker = browser.serviceWorker;
    if (!serviceWorker) {
      localize(offline, 'offlineUnsupported');
      return;
    }
    const registration = await serviceWorker.register('./sw.js');
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) offlineFailed();
    });
    const { active } = await serviceWorker.ready;
    if (!await checkOffline(active)) return offlineFailed();
    localize(offline, 'offlineReady');
    availability.querySelector('svg').removeAttribute('hidden');
  } catch {
    offlineFailed();
  }
}
