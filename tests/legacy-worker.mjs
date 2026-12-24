// Workers have their own globals. Mirror the missing APIs in tests/index.html.
delete Object.hasOwn;
delete Promise.withResolvers;
delete Promise.try;
delete URL.parse;
export const { WorkerMessageHandler } = await import('../vendor/pdfjs/pdf.worker.mjs');
