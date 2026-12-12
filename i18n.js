const messages = {
  en: {
    title: 'PDF Unpack', appName: 'PDF Unpack', description: 'Extract attached files from PDFs on your device.',
    eyebrow: 'PDF → FILES', intro: 'Extract files from a PDF and share them.', language: 'Language',
    document: 'Document', choosePDF: 'Choose a PDF', fileHint: 'Embedded attachments only, not page text or images. PDF up to 100 MB.',
    clear: 'Clear', cancel: 'Cancel', extracting: 'Extracting attachments', results: 'Found files',
    privacy: 'PDFs and attachments are processed on your device. Documents are never uploaded.',
    offlinePreparing: 'Preparing offline access…', offlineReady: 'Ready to work offline',
    offlineFailed: 'Offline access is not ready. Open the app again with an internet connection.',
    offlineUnsupported: 'This browser does not support offline access.',
    iphoneHelp: 'How to use on iPhone',
    iphoneOpen: 'In Mail, open the PDF → Share → Save to Files. Then select it here.',
    iphoneInstall: 'To add the app to your Home Screen, open this site in Safari → Share → Add to Home Screen.',
    iphoneOffline: 'To work offline, the PDF must also be downloaded to your device.',
    passwordTitle: 'PDF password', passwordPrompt: 'Enter the document password.',
    passwordIncorrect: 'Incorrect password. Try again.', password: 'Password', open: 'Open',
    share: 'Open in…', shareFile: 'Open {name} in another app', download: 'Download', downloadFile: 'Download {name}',
    downloadHint: 'Downloading is available for this file or browser.',
    shareFailed: 'This browser could not share the file. Use Download, then share it from your Files or Downloads app.', opening: 'Opening PDF…',
    tooLarge: 'This PDF is larger than 100 MB. Choose a smaller document.',
    progress: 'Checking pages: {page} of {total}…', found: 'Attachments found: {count}',
    empty: 'This PDF has no attached files.',
    InvalidPDFException: 'Could not open the PDF. The file is damaged or has a different format.',
    PasswordException: 'A PDF password is required to extract attachments. Try opening the document with its password.',
    UnknownErrorException: 'Could not check the entire PDF. The file may be damaged or use an unsupported format.',
    partial: 'Recovered files: {count}. Some pages or attachments could not be read.',
    attachmentUnreadable: 'Could not read all pages or attachments. Try another copy of this PDF.',
    extractFailed: 'Could not extract attachments.',
    file: 'File', bytes: 'B', kilobytes: 'KB', megabytes: 'MB',
    fileInfo: '{name} · {size}', fileMeta: '{size} · {type}', blank: '',
  },
  ru: {
    title: 'PDF Unpack', appName: 'PDF Unpack', description: 'Извлечение вложенных файлов из PDF прямо на устройстве.',
    eyebrow: 'PDF → ФАЙЛЫ', intro: 'Достаньте файлы из PDF и поделитесь ими.', language: 'Язык',
    document: 'Документ', choosePDF: 'Выберите PDF', fileHint: 'Только вложенные файлы, не текст и изображения страниц. PDF до 100 МБ.',
    clear: 'Очистить', cancel: 'Отмена', extracting: 'Извлечение вложений', results: 'Найденные файлы',
    privacy: 'PDF и вложения обрабатываются на устройстве. Документы никуда не загружаются.',
    offlinePreparing: 'Подготовка работы без интернета…', offlineReady: 'Готово к работе без интернета',
    offlineFailed: 'Офлайн-режим не подготовлен. Откройте приложение с интернетом ещё раз.',
    offlineUnsupported: 'Этот браузер не поддерживает офлайн-режим.',
    iphoneHelp: 'Как пользоваться на iPhone',
    iphoneOpen: 'В Почте откройте PDF → «Поделиться» → «Сохранить в Файлы». Затем выберите его здесь.',
    iphoneInstall: 'Чтобы добавить приложение на экран «Домой», откройте этот сайт в Safari → «Поделиться» → «На экран “Домой”».',
    iphoneOffline: 'Для работы без сети сам PDF тоже должен быть скачан на устройство.',
    passwordTitle: 'Пароль PDF', passwordPrompt: 'Введите пароль документа.',
    passwordIncorrect: 'Неверный пароль. Попробуйте ещё раз.', password: 'Пароль', open: 'Открыть',
    share: 'Открыть в…', shareFile: 'Открыть {name} в другом приложении', download: 'Скачать', downloadFile: 'Скачать {name}',
    downloadHint: 'Для этого файла или браузера доступно скачивание.',
    shareFailed: 'Браузер не смог отправить файл. Нажмите «Скачать», затем поделитесь им из приложения «Файлы» или «Загрузки».', opening: 'Открываю PDF…',
    tooLarge: 'Этот PDF больше 100 МБ. Выберите документ поменьше.',
    progress: 'Проверяю страницы: {page} из {total}…', found: 'Найдено вложений: {count}',
    empty: 'В этом PDF нет вложенных файлов.',
    InvalidPDFException: 'Не удалось открыть PDF. Файл повреждён или имеет другой формат.',
    PasswordException: 'Для извлечения нужен пароль PDF. Попробуйте открыть документ с паролем.',
    UnknownErrorException: 'Не удалось проверить весь PDF. Файл может быть повреждён или использовать неподдерживаемый формат.',
    partial: 'Извлечено файлов: {count}. Часть страниц или вложений не удалось прочитать.',
    attachmentUnreadable: 'Не удалось прочитать страницы или вложения. Попробуйте другую копию PDF.',
    extractFailed: 'Не удалось извлечь вложения.',
    file: 'Файл', bytes: 'Б', kilobytes: 'КБ', megabytes: 'МБ',
    fileInfo: '{name} · {size}', fileMeta: '{size} · {type}', blank: '',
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
