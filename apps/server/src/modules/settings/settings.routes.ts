import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../lib/http.js';
import { requireAuth } from '../auth/auth.service.js';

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
}
