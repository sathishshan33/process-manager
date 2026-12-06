import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

const DUMP_PREFIX = 'server-manager-backup-';
const STALE_DUMP_MS = 60 * 60 * 1000;
let activeDumps = 0;

export interface DatabaseDump {
  filePath: string;
  downloadName: string;
}

function timestamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function dumpCommand(): string {
  return (
    process.env.SERVER_MANAGER_MYSQLDUMP_PATH ??
    (existsSync('/usr/bin/mysqldump') ? '/usr/bin/mysqldump' : '/usr/bin/mariadb-dump')
  );
}

function databaseArguments(): { args: string[]; password: string } {
  let url: URL;
  try {
    url = new URL(config.databaseUrl);
  } catch {
    throw new AppError('Database configuration is invalid', {
      statusCode: 500,
      code: 'database_dump_config',
    });
  }
  if (url.protocol !== 'mysql:' && url.protocol !== 'mariadb:') {
    throw new AppError('Database configuration is invalid', {
      statusCode: 500,
      code: 'database_dump_config',
    });
  }
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (!database) {
    throw new AppError('Database name is not configured', {
      statusCode: 500,
      code: 'database_dump_config',
    });
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = url.port || '3306';
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const args = [
    '--host',
    host,
    '--port',
    port,
    '--user',
    user,
    '--single-transaction',
    '--quick',
    '--routines',
    '--events',
    '--triggers',
    '--default-character-set=utf8mb4',
    '--databases',
    database,
  ];
  if (config.databaseSsl) args.push('--ssl');
  return { args, password };
}

async function cleanupStaleDumps(): Promise<void> {
  try {
    const entries = await readdir(config.tmpDir);
    const cutoff = Date.now() - STALE_DUMP_MS;
    await Promise.all(
      entries
        .filter((entry) => entry.startsWith(DUMP_PREFIX) && entry.endsWith('.sql'))
        .map(async (entry) => {
          const filePath = path.join(config.tmpDir, entry);
          try {
            const info = await stat(filePath);
            if (info.mtimeMs < cutoff) await unlink(filePath);
          } catch {
            // Ignore files that disappeared or cannot be inspected.
          }
        }),
    );
  } catch {
    // The temp directory is created at startup; cleanup is best effort.
  }
}

export async function createDatabaseDump(): Promise<DatabaseDump> {
  if (activeDumps >= 2) {
    throw new AppError('A database backup is already being prepared', {
      statusCode: 409,
      code: 'database_dump_busy',
    });
  }
  activeDumps += 1;
  await cleanupStaleDumps();

  const filePath = path.join(config.tmpDir, `${DUMP_PREFIX}${randomUUID()}.sql`);
  const output = createWriteStream(filePath, { mode: 0o600 });
  let stderr = '';
  let child: ReturnType<typeof spawn> | null = null;

  try {
    const { args, password } = databaseArguments();
    child = spawn(dumpCommand(), args, {
      env: { ...process.env, MYSQL_PWD: password },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (!child.stdout) throw new Error('mysqldump stdout stream is unavailable');
    const childStdout = child.stdout;

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 8_000) stderr += chunk.toString('utf8');
    });

    const exit = new Promise<number | null>((resolve, reject) => {
      child?.once('error', reject);
      child?.once('close', (code) => resolve(code));
    });
    const exitCode = await Promise.all([pipeline(childStdout, output), exit]).then(
      (result) => result[1],
    );
    if (exitCode !== 0) {
      throw new Error(`mysqldump exited with code ${exitCode ?? 'unknown'}`);
    }

    const info = await stat(filePath);
    if (info.size === 0) {
      throw new Error('mysqldump produced an empty file');
    }

    logger.info({ bytes: info.size }, 'database backup prepared');
    return {
      filePath,
      downloadName: `server-manager-backup-${timestamp()}.sql`,
    };
  } catch (error) {
    if (child && !child.killed) child.kill('SIGKILL');
    output.destroy();
    await unlink(filePath).catch(() => undefined);
    logger.error({ err: error, stderr: stderr.slice(0, 2_000) }, 'database backup failed');
    throw new AppError('Database backup could not be created', {
      statusCode: 500,
      code: 'database_dump_failed',
    });
  } finally {
    activeDumps = Math.max(0, activeDumps - 1);
  }
}

export async function removeDatabaseDump(filePath: string): Promise<void> {
  await unlink(filePath).catch(() => undefined);
}
