import { Pool, type QueryResult, type QueryResultRow } from 'pg';

export interface Db {
  query<T extends QueryResultRow = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>>;
}

export function createPgPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
      ? undefined
      : { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 10000,
  });
}
