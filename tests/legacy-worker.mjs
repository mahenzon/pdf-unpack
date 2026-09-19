// Workers have their own globals: test the missing API in both contexts.
delete Promise.withResolvers;
export const { WorkerMessageHandler } = await import('../pdf-worker.js');
