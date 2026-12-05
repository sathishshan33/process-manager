import { migrate } from 'drizzle-orm/mysql2/migrator';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { db } from './client.js';

export async function runMigrations(): Promise<void> {
  logger.info({ folder: config.migrationsFolder }, 'applying database migrations');
  await migrate(db, { migrationsFolder: config.migrationsFolder });
  logger.info('database migrations are up to date');
}
