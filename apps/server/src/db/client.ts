import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import * as schema from './schema.js';

const pool = mysql.createPool({
  uri: config.databaseUrl,
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 5,
  idleTimeout: 60_000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  timezone: 'Z',
  dateStrings: false,
  ...(config.databaseSsl ? { ssl: { rejectUnauthorized: true } } : {}),
});

pool.on('connection', (connection) => {
  // The mysql2 pool 'connection' event exposes the callback-style connection,
  // not the promise wrapper.
  const callbackConnection = connection as unknown as {
    query: (sql: string, callback: (error: Error | null) => void) => void;
  };
  callbackConnection.query("SET time_zone = '+00:00'", (error) => {
    if (error) logger.warn({ err: error }, 'failed to set database timezone');
  });
});

export const db = drizzle(pool, { schema, mode: 'default' });
export type Database = typeof db;

export async function pingDatabase(): Promise<void> {
  await pool.query('SELECT 1');
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}

export { pool };
