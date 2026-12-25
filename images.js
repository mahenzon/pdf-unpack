import { AnnotationMode, ImageKind, OPS } from './vendor/pdfjs/pdf.mjs';

// Workers without OffscreenCanvas return pixels instead of an ImageBitmap.
// Expand them a few rows at a time to avoid a second full-size RGBA buffer.
function drawPixels(context, { data, kind, width, height }) {
  const stride = kind === ImageKind.GRAYSCALE_1BPP ? Math.ceil(width / 8)
    : width * (kind === ImageKind.RGB_24BPP ? 3 : 4);
  if (data.length < stride * height) throw new Error('Incomplete PDF image');
  const rows = Math.min(32, height);
  const strip = context.createImageData(width, rows);
  const rgba = strip.data;
  for (let y = 0; y < height; y += rows) {
    const count = Math.min(rows, height - y) * width;
    if (kind === ImageKind.RGBA_32BPP) {
      const start = y * stride;
      rgba.set(data.subarray(start, start + count * 4));
    } else if (kind === ImageKind.RGB_24BPP) {
      let offset = y * stride;
      for (let i = 0; i < count * 4; i += 4) {
        rgba[i] = data[offset++];
        rgba[i + 1] = data[offset++];
        rgba[i + 2] = data[offset++];
        rgba[i + 3] = 255;
      }
    } else if (kind === ImageKind.GRAYSCALE_1BPP) {
      let i = 0;
      for (let row = y; row < Math.min(y + rows, height); row++) {
        for (let x = 0; x < width; x++) {
          const value = data[row * stride + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0;
          rgba[i++] = value;
          rgba[i++] = value;
          rgba[i++] = value;
          rgba[i++] = 255;
        }
      }
    } else {
      throw new Error('Unsupported PDF image format');
    }
    context.putImageData(strip, 0, y);
  }
}

export async function encodeImage(image) {
  if (!image) throw new Error('PDF image failed to decode');
  const { width, height, bitmap } = image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext('2d');
    if (bitmap) context.drawImage(bitmap, 0, 0);
    else drawPixels(context, image);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not encode PNG');

    // Keep only a small preview in the list, even for full-page scans.
    const preview = document.createElement('canvas');
    const scale = Math.min(1, 120 / Math.max(width, height));
    preview.width = Math.max(1, Math.round(width * scale));
    preview.height = Math.max(1, Math.round(height * scale));
    const small = preview.getContext('2d');
    if (small) small.drawImage(canvas, 0, 0, preview.width, preview.height);
    return { blob, width, height, thumbnail: small && preview.toDataURL() };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function* pageImages(page) {
  // The unoptimized operator list exposes individual images without rendering
  // the page, its text, vector paths or annotation appearances.
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: AnnotationMode.DISABLE });
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i];
    if (op === OPS.paintImageXObject || op === OPS.paintImageXObjectRepeat) {
      const [id] = argsArray[i];
      const objects = id.startsWith('g_') ? page.commonObjs : page.objs;
      // The worker can finish the operator list before decoding the image.
      yield new Promise(resolve => objects.get(id, resolve));
    } else if (op === OPS.paintInlineImageXObject) {
      yield argsArray[i][0];
    }
  }
}
