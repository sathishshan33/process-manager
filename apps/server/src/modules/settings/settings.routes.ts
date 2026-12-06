import { createReadStream } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../lib/http.js';
import { requireAuth } from '../auth/auth.service.js';
import { createDatabaseDump, removeDatabaseDump } from './database-backup.js';

const updateSchema = z
  .object({
    logRetentionDays: z.number().int().min(1).max(365).optional(),
    logMaxFileBytes: z.number().int().min(65_536).max(500 * 1024 * 1024).optional(),
    logMaxFiles: z.number().int().min(1).max(100).optional(),
    metricsRetentionHours: z.number().int().min(1).max(24 * 90).optional(),
    autoRestartEnabled: z.boolean().optional(),
    defaultStopTimeoutMs: z.number().int().min(500).max(120_000).optional(),
  })
  .strict();

export async function registerSettingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/settings', { preHandler: requireAuth }, async () => {
    return app.settingsService.get();
  });

  app.patch('/api/settings', { preHandler: requireAuth }, async (request) => {
    const patch = parseInput(updateSchema, request.body, 'Settings');
    const settings = await app.settingsService.update(patch);
    app.processManager.setAutoRestartEnabled(settings.autoRestartEnabled);
    app.resourceMonitor.updateSettings(settings);
    return settings;
  });

  app.get(
    '/api/settings/database-dump',
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 2, timeWindow: '1 minute' } },
    },
    async (_request, reply) => {
      const dump = await createDatabaseDump();
      const stream = createReadStream(dump.filePath);
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        stream.destroy();
        void removeDatabaseDump(dump.filePath);
      };
      stream.once('end', cleanup);
      stream.once('error', cleanup);
      stream.once('close', cleanup);
      reply.raw.once('close', cleanup);
      reply.raw.once('error', cleanup);
      reply
        .header('Content-Type', 'application/sql; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${dump.downloadName}"`)
        .header('Cache-Control', 'no-store');
      return reply.send(stream);
    },
  );
}
