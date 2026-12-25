// Workers have their own globals. Mirror the missing APIs in tests/index.html.
delete Object.hasOwn;
delete Promise.withResolvers;
delete Promise.try;
delete URL.parse;
// Exercise the packed, RGB and RGBA image buffers used on older devices.
delete self.OffscreenCanvas;
export const { WorkerMessageHandler } = await import('../vendor/pdfjs/pdf.worker.mjs');
