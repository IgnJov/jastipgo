import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb, ensureInitialized } from '../server/dist/db/pool.js';
import { createApp } from '../server/dist/app.js';

let appPromise: Promise<ReturnType<typeof createApp>> | null = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const db = getDb();
      await ensureInitialized(db);
      return createApp(db);
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await getApp();
    return app(req as never, res as never);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'Gagal menghubungkan ke database Neon PostgreSQL.',
        detail: (err as Error).message,
      }),
    );
  }
}
