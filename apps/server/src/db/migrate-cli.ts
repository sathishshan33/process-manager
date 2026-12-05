import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { closeDatabase, pingDatabase } from './client.js';
import { runMigrations } from './migrate.js';

async function main(): Promise<void> {
  try {
    await pingDatabase();
    await runMigrations();
    logger.info({ database: new URL(config.databaseUrl).pathname.slice(1) }, 'migrations complete');
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'migration failed');
  process.exitCode = 1;
});
