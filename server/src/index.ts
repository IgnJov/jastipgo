import { newDb } from 'pg-mem';
import { createPgPool, type Db } from './db/connection.js';
import { ensureInitialized } from './db/pool.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);

async function start() {
  let db: Db;
  if (process.env.DATABASE_URL) {
    db = createPgPool(process.env.DATABASE_URL);
    console.log('Connecting JastipGo API to PostgreSQL (DATABASE_URL)...');
  } else {
    const mem = newDb();
    const pgAdapter = mem.adapters.createPg();
    db = new pgAdapter.Pool() as unknown as Db;
    console.log('DATABASE_URL not set — running JastipGo API with in-memory PostgreSQL (pg-mem) for local dev.');
  }

  await ensureInitialized(db);
  const app = createApp(db);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JastipGo API running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start JastipGo API:', err);
  process.exit(1);
});
