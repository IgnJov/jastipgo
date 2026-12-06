import { createPgPool, type Db } from './connection.js';
import { initSchema } from './schema.js';
import { seedDatabase } from './seed.js';

let cachedDb: Db | null = null;
let initPromise: Promise<void> | null = null;

export function getDb(): Db {
  if (cachedDb) return cachedDb;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL belum dikonfigurasi. Tambahkan connection string Neon PostgreSQL di environment variable DATABASE_URL.',
    );
  }
  cachedDb = createPgPool(connectionString);
  return cachedDb;
}

export async function ensureInitialized(db: Db): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await initSchema(db);
      await seedDatabase(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}
