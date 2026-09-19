import './compat.js';
import { getDocument, GlobalWorkerOptions, PasswordResponses } from './vendor/pdfjs/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('./pdf-worker.js', import.meta.url).href;
export { PasswordResponses };

export function openPDF(data) {
  return getDocument({ data, isEvalSupported: false, useSystemFonts: false, stopAtErrors: true });
}

const mimeTypes = {
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', json: 'application/json',
  xml: 'application/xml', zip: 'application/zip', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  rtf: 'application/rtf', mp3: 'audio/mpeg', mp4: 'video/mp4', ics: 'text/calendar', eml: 'message/rfc822',
};

export function safeName(name) {
  return String(name || '').split(/[/\\]/).pop().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/^\.+$/, '') || 'attachment';
}

export async function extractAttachments(pdf, onProgress = () => {}) {
  const files = [];
  const seen = new Set();
  const ids = new Set();
  async function add(id, attachment) {
    if (id && ids.has(id)) return;
    const content = attachment.content ?? (id ? await pdf.getAttachmentContent(id) : null);
    if (!(content instanceof Uint8Array)) throw Object.assign(new Error('Unreadable attachment'), { code: 'attachmentUnreadable' });
    const name = safeName(attachment.filename);
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', content)), b => b.toString(16).padStart(2, '0')).join('');
    const key = `${name}:${hash}`;
    if (!seen.has(key)) {
      files.push(new File([content], name, { type: mimeTypes[name.split('.').pop().toLowerCase()] || 'application/octet-stream' }));
      seen.add(key);
    }
    if (id) ids.add(id);
  }
  for (const [id, attachment] of await pdf.getAttachments() || []) await add(id, attachment);
  // ponytail: scan pages sequentially to limit memory; no page rendering is needed.
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    try {
      for (const annotation of await page.getAnnotations({ intent: 'any' })) {
        if (annotation.file) await add(annotation.fileId, annotation.file);
      }
    } finally {
      page.cleanup();
    }
    onProgress(number, pdf.numPages);
  }
  return files;
}
