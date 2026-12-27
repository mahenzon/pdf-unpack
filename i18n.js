const messages = {
  en: {
    title: 'PDF Unpack', appName: 'PDF Unpack', description: 'Extract attachments and page images from PDFs on your device.',
    headline: 'Extract PDF attachments', language: 'Language', more: 'More options',
    document: 'Document', choosePDF: 'Choose PDF', another: 'Choose another PDF',
    drop: 'or drag and drop here', onePDF: 'Drop one PDF at a time.',
    clear: 'Clear', cancel: 'Cancel', extracting: 'Checking PDF', includeImages: 'Include page images',
    imageHint: 'Pictures and scans as PNGs',
    privacy: 'Your PDF stays on this device',
    offlinePreparing: 'Preparing offline access…', offlineReady: 'Ready offline',
    offlineFailed: 'Offline access failed. Reopen the app while online.',
    offlineUnsupported: 'Offline access unavailable',
    help: 'How it works',
    shareApp: 'Share app', appLink: 'App link', linkCopied: 'App link copied', copyLink: 'Copy the app link below.',
    scope: 'Choose a PDF to see its attachments. Turn on “Include page images” to save pictures and scans as PNGs. Text and vector drawings are skipped. This browser remembers your choice.',
    sourceCode: 'View source on GitHub',
    install: 'Install app', installTitle: 'Install PDF Unpack', close: 'Close',
    iphoneInstall: 'In Safari, tap Share → Add to Home Screen → Add. Turn on Open as Web App if offered.',
    androidInstall: 'In Chrome, tap ⋮ → Add to Home screen → Install. Some versions show Install app in the menu.',
    offlineHelp: 'Open the installed app online once. Wait for “Ready offline” and keep your PDF on the device.',
    emptyFile: 'This file is empty. Download the PDF again and retry.',
    NotFoundError: 'The file is no longer available. Choose it again.',
    NotReadableError: 'Could not read the file. Save it on your device and try again.',
    passwordTitle: 'PDF password', passwordPrompt: 'Enter the document password.',
    passwordIncorrect: 'Incorrect password. Try again.', password: 'Password', open: 'Open',
    share: 'Open in…', shareFile: 'Open in… ({name})', download: 'Download', downloadFile: 'Download {name}',
    shareFailed: 'This browser could not share the file. Use Download, then share it from your Files or Downloads app.', opening: 'Opening PDF…',
    progress: 'Checking pages: {page} of {total}…', attachments: 'Attachments ({count})', images: 'Page images ({count})',
    downloadAll: 'Download all (ZIP)', preparingZip: 'Preparing ZIP…',
    downloadAttachments: 'Download all attachments (ZIP)', downloadImages: 'Download all page images (ZIP)',
    empty: 'This PDF has no attached files.',
    emptyWithImages: 'This PDF has no attachments or page images.',
    foundWithImages: 'Attachments ({attachments}) · Page images ({images})',
    imageMeta: '{width} × {height} · {size}',
    InvalidPDFException: 'Could not open the PDF. The file is damaged or has a different format.',
    PasswordException: 'Try opening this PDF with its password.',
    UnknownErrorException: 'Could not check the entire PDF. The file may be damaged or use an unsupported format.',
    partial: 'Recovered files: {count}. Some PDF content could not be read.',
    attachmentUnreadable: 'Could not read all PDF content. Try another copy of this PDF.',
    engineFailed: 'The PDF reader could not load. Reopen the app online or try an updated browser.',
    extractFailed: 'Could not extract files. Try another copy of this PDF.',
    file: 'File', bytes: 'B', kilobytes: 'KB', megabytes: 'MB',
    size: '{size}', fileMeta: '{size} · {type}', blank: '',
  },
  ru: {
    title: 'PDF Unpack', appName: 'PDF Unpack', description: 'Извлечение вложений и изображений из PDF прямо на устройстве.',
    headline: 'Вложения из PDF', language: 'Язык', more: 'Ещё',
    document: 'Документ', choosePDF: 'Выбрать PDF', another: 'Выбрать другой PDF',
    drop: 'или перетащите файл сюда', onePDF: 'Перетащите один PDF за раз.',
    clear: 'Очистить', cancel: 'Отмена', extracting: 'Проверка PDF', includeImages: 'Извлекать картинки со страниц',
    imageHint: 'Фото и сканы в PNG',
    privacy: 'PDF остаётся на устройстве',
    offlinePreparing: 'Подготовка к работе без сети…', offlineReady: 'Доступно офлайн',
    offlineFailed: 'Не удалось настроить работу без сети. Откройте приложение ещё раз с интернетом.',
    offlineUnsupported: 'Работа без сети недоступна',
    help: 'Как это работает',
    shareApp: 'Поделиться приложением', appLink: 'Ссылка на приложение',
    linkCopied: 'Ссылка на приложение скопирована', copyLink: 'Скопируйте ссылку на приложение ниже.',
    scope: 'Выберите PDF, чтобы увидеть вложения. Включите «Извлекать картинки со страниц», чтобы сохранить картинки и сканы в формате PNG. Текст и векторные рисунки программа пропустит. Браузер запомнит ваш выбор.',
    sourceCode: 'Исходный код на GitHub',
    install: 'Установить', installTitle: 'Установить PDF Unpack', close: 'Закрыть',
    iphoneInstall: 'В Safari нажмите «Поделиться» → «На экран Домой» → «Добавить». Если есть пункт «Открывать как веб-приложение», включите его.',
    androidInstall: 'В Chrome нажмите ⋮ → «Добавить на главный экран» → «Установить». В некоторых версиях выберите «Установить приложение» в меню.',
    offlineHelp: 'Первый раз откройте приложение с интернетом. Дождитесь сообщения «Доступно офлайн» и сохраните PDF на устройстве.',
    emptyFile: 'Файл пуст. Скачайте PDF ещё раз и повторите попытку.',
    NotFoundError: 'Файл больше недоступен. Выберите его заново.',
    NotReadableError: 'Не удалось прочитать файл. Сохраните его на устройстве и попробуйте ещё раз.',
    passwordTitle: 'Пароль PDF', passwordPrompt: 'Введите пароль документа.',
    passwordIncorrect: 'Неверный пароль. Попробуйте ещё раз.', password: 'Пароль', open: 'Открыть',
    share: 'Открыть в…', shareFile: 'Открыть в… ({name})', download: 'Скачать', downloadFile: 'Скачать {name}',
    shareFailed: 'Браузер не смог отправить файл. Нажмите «Скачать», затем поделитесь им из приложения «Файлы» или «Загрузки».', opening: 'Открываю PDF…',
    progress: 'Проверяю страницы: {page} из {total}…', attachments: 'Вложения ({count})', images: 'Картинки ({count})',
    downloadAll: 'Скачать всё (ZIP)', preparingZip: 'Подготовка ZIP…',
    downloadAttachments: 'Скачать все вложения (ZIP)', downloadImages: 'Скачать все картинки (ZIP)',
    empty: 'В этом PDF нет вложенных файлов.',
    emptyWithImages: 'В этом PDF нет вложений и картинок на страницах.',
    foundWithImages: 'Вложения ({attachments}) · Картинки ({images})',
    imageMeta: '{width} × {height} · {size}',
    InvalidPDFException: 'Не удалось открыть PDF. Файл повреждён или имеет другой формат.',
    PasswordException: 'Для извлечения нужен пароль PDF. Попробуйте открыть документ с паролем.',
    UnknownErrorException: 'Не удалось проверить весь PDF. Файл может быть повреждён или использовать неподдерживаемый формат.',
    partial: 'Извлечено файлов: {count}. Часть содержимого PDF не удалось прочитать.',
    attachmentUnreadable: 'Не удалось прочитать весь PDF. Попробуйте другую копию файла.',
    engineFailed: 'Не удалось загрузить модуль PDF. Откройте приложение с интернетом или обновите браузер.',
    extractFailed: 'Не удалось извлечь файлы. Попробуйте другую копию PDF.',
    file: 'Файл', bytes: 'Б', kilobytes: 'КБ', megabytes: 'МБ',
    size: '{size}', fileMeta: '{size} · {type}', blank: '',
  },
};

export const languageKey = 'pdf-attachments-language';
export function preferredLanguage(saved, browserLanguage) {
  return ['ru', 'en'].includes(saved) ? saved : /^ru(?:-|$)/i.test(browserLanguage || '') ? 'ru' : 'en';
}
let saved;
try { saved = localStorage.getItem(languageKey); } catch { /* Storage may be unavailable. */ }
let language = preferredLanguage(saved, navigator.language);

export function t(key, params = {}) {
  const values = { ...params };
  if ('bytes' in params) {
    const bytes = params.bytes;
    values.size = bytes < 1024 ? `${bytes} ${messages[language].bytes}`
      : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} ${messages[language].kilobytes}`
      : `${(bytes / 1024 ** 2).toFixed(1)} ${messages[language].megabytes}`;
    values.type = params.type || messages[language].file;
  }
  return messages[language][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}
function render(element) {
  const params = JSON.parse(element.dataset.i18nParams || '{}');
  for (const [attribute, key] of Object.entries(JSON.parse(element.dataset.i18n))) {
    const text = t(key, params);
    if (attribute === 'text') element.textContent = text;
    else element.setAttribute(attribute, text);
  }
}
export function localize(element, key, params = {}, attribute = 'text') {
  element.dataset.i18n = JSON.stringify({ ...JSON.parse(element.dataset.i18n || '{}'), [attribute]: key });
  element.dataset.i18nParams = JSON.stringify(params);
  render(element);
}
export function setLanguage(value) {
  language = preferredLanguage(value, navigator.language);
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(render);
  document.getElementById('language').value = language;
}
export function initLanguage() {
  setLanguage(language);
  document.getElementById('language').addEventListener('change', event => {
    setLanguage(event.target.value);
    try { localStorage.setItem(languageKey, language); } catch { /* Keep the choice for this visit. */ }
  });
}
