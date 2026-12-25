import './compat.js';
import { getDocument, GlobalWorkerOptions, PasswordResponses, PDFDataRangeTransport } from './vendor/pdfjs/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.mjs', import.meta.url).href;
export { PasswordResponses };

export async function extractPDF(file, { signal, onPassword, onProgress, includeImages = false } = {}) {
  const range = new PDFDataRangeTransport(file.size, null);
  const rangeChunkSize = 64 * 1024;
  let previousEnd, consecutive = 0, readSize = rangeChunkSize;
  // PDF.js has no range-error callback. A failed read must interrupt opening or scanning.
  const { promise: stopped, reject } = Promise.withResolvers();
  const cancel = () => reject(new DOMException('Cancelled', 'AbortError'));
  range.requestDataRange = async (begin, end) => {
    try {
      // PDF.js retries parsing an object from the start when it needs another chunk.
      // Only read ahead in whole chunks after a series of adjacent requests.
      if (begin !== previousEnd || end - begin !== rangeChunkSize) {
        consecutive = 0;
        readSize = rangeChunkSize;
      }
      if (++consecutive > 4) {
        readSize = Math.min(readSize * 2, 16 * 1024 ** 2);
        end = Math.min(file.size, begin + readSize);
      }
      previousEnd = end;
      const buffer = await file.slice(begin, end).arrayBuffer();
      if (buffer.byteLength !== end - begin) throw new DOMException('Incomplete read', 'NotReadableError');
      if (task.destroyed) return;
      const bytes = new Uint8Array(buffer);
      // PDF.js checks instanceof ArrayBuffer, even for files passed from another window.
      range.onDataRange(begin, buffer instanceof ArrayBuffer ? bytes : bytes.slice());
    } catch (error) {
      reject(error);
    }
  };
  const task = getDocument({
    range, rangeChunkSize, disableStream: true, disableAutoFetch: true,
    isEvalSupported: false, useSystemFonts: false, stopAtErrors: true,
  });
  task.onPassword = onPassword;
  signal?.addEventListener('abort', cancel);
  try {
    if (signal?.aborted) cancel();
    const pdf = await Promise.race([task.promise, stopped]);
    return await Promise.race([extractAttachments(pdf, onProgress, includeImages), stopped]);
  } finally {
    signal?.removeEventListener('abort', cancel);
    await task.destroy().catch(() => {});
  }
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
  return String(name || '').split(/[/\\]/).pop().normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[<>:"|?*]/g, '_').replace(/^[. ]+|[. ]+$/g, '').trim() || 'attachment';
}

function uniqueName(name, used) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${stem} (${i})${extension}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

// Most names are unique. Only reread bytes on a possible collision, in bounded chunks.
async function sameBytes(file, bytes) {
  const chunkSize = 256 * 1024;
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    const chunk = new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer());
    for (let i = 0; i < chunk.length; i++) if (bytes[offset + i] !== chunk[i]) return false;
  }
  return true;
}

export async function extractAttachments(pdf, onProgress = () => {}, includeImages = false) {
  const files = [];
  const pendingImages = [];
  const imageRefs = new Set();
  const candidates = new Map();
  const usedNames = new Set();
  const ids = new Set();
  let incomplete = false;

  // A bad reference, image or page shouldn't discard unrelated readable files.
  async function read(operation) {
    if (pdf.loadingTask?.destroyed) throw new DOMException('Cancelled', 'AbortError');
    try {
      return await operation();
    } catch (error) {
      if (pdf.loadingTask?.destroyed || ['AbortException', 'PasswordException'].includes(error.name)) throw error;
      incomplete = true;
      return null;
    }
  }

  async function add(id, attachment) {
    if (id != null && ids.has(id)) return;
    const content = attachment?.content ?? (id != null ? await read(() => pdf.getAttachmentContent(id)) : null);
    if (!(content instanceof Uint8Array)) {
      incomplete = true;
      return;
    }
    if (id != null) ids.add(id);
    const name = safeName(attachment.filename);
    const key = `${content.byteLength}:${name}`;
    const matches = candidates.get(key) || [];
    for (const previous of matches) if (await sameBytes(previous, content)) return;

    const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    const type = Object.hasOwn(mimeTypes, extension) ? mimeTypes[extension] : 'application/octet-stream';
    const file = new File([content], uniqueName(name, usedNames), { type });
    matches.push(file);
    candidates.set(key, matches);
    files.push(file);
  }

  const imageTools = includeImages && await read(() => import('./images.js'));
  async function addImages(page) {
    let index = 0;
    for await (const image of imageTools.pageImages(page)) {
      if (image?.ref && imageRefs.has(image.ref)) continue;
      const png = await read(() => imageTools.encodeImage(image));
      if (!png) continue;
      if (image.ref) imageRefs.add(image.ref);
      pendingImages.push({ ...png, name: `page-${page.pageNumber}-image-${++index}.png` });
    }
  }

  const catalog = await read(() => pdf.getAttachments());
  for (const [id, attachment] of catalog || []) await add(id, attachment);
  // Scan sequentially and release each page without rendering it.
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await read(() => pdf.getPage(number));
    if (page) {
      try {
        const annotations = await read(() => page.getAnnotations({ intent: 'any' }));
        for (const annotation of annotations || []) {
          if (annotation.file) await add(annotation.fileId, annotation.file);
        }
        if (imageTools) await read(() => addImages(page));
      } finally {
        page.cleanup();
      }
    }
    onProgress(number, pdf.numPages);
  }
  // Give original attachment names priority, even for annotations on later pages.
  const images = pendingImages.map(({ blob, name, ...metadata }) => {
    const file = new File([blob], uniqueName(name, usedNames), { type: blob.type });
    return { file, ...metadata };
  });
  return { files, images, incomplete };
}
