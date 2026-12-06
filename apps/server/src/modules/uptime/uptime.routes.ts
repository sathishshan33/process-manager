import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { UptimeStatusResponse } from '@server-manager/shared';
import { requireAuth } from '../auth/auth.service.js';
import { ValidationError } from '../../lib/errors.js';
import { parseInput } from '../../lib/http.js';
import { calculateUptimeStats, buildUptimeTimeline } from './uptime-analytics.js';
import { UptimeMonitor } from './uptime-monitor.js';
import {
  listUptimeChecksBetween,
  queryUptimeHistory,
  toUptimeCheckDto,
} from './uptime.repository.js';
import { uptimeSettingsSchema } from './uptime-settings.js';

const MAX_RANGE_MS = 365 * 24 * 60 * 60 * 1000;

function parseDateValue(value: unknown, fallback: Date): Date {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Invalid uptime date range');
  }
  return parsed;
}

function parseRange(query: unknown): { from: Date; to: Date } {
  const value = (query ?? {}) as { from?: unknown; to?: unknown };
  const to = parseDateValue(value.to, new Date());
  const from = parseDateValue(value.from, new Date(to.getTime() - 24 * 60 * 60 * 1000));
  if (from.getTime() >= to.getTime()) {
    throw new ValidationError('Uptime range start must be before end');
  }
  if (to.getTime() - from.getTime() > MAX_RANGE_MS) {
    throw new ValidationError('Uptime range cannot exceed 365 days');
  }
  return { from, to };
}

const historySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const settingsSchema = uptimeSettingsSchema.partial().strict();

export async function registerUptimeRoutes(
  app: FastifyInstance,
  monitor: UptimeMonitor,
): Promise<void> {
  const guard = { preHandler: requireAuth };
  const analyticsGuard = {
    preHandler: requireAuth,
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  };

  app.get('/api/uptime/status', guard, async (): Promise<UptimeStatusResponse> => {
    return {
      settings: monitor.getSettings(),
      current: await monitor.getCurrentStatus(),
    };
  });

  app.get('/api/uptime/stats', analyticsGuard, async (request) => {
    const { from, to } = parseRange(request.query);
    const rows = await listUptimeChecksBetween(from, to);
    return calculateUptimeStats(rows, from, to);
  });

  app.get('/api/uptime/timeline', analyticsGuard, async (request) => {
    const { from, to } = parseRange(request.query);
    const rows = await listUptimeChecksBetween(from, to);
    return buildUptimeTimeline(rows, from, to);
  });

  app.get('/api/uptime/history', analyticsGuard, async (request) => {
    const { from, to } = parseRange(request.query);
    const options = parseInput(historySchema, request.query, 'Uptime history query');
    const result = await queryUptimeHistory({ from, to, ...options });
    return {
      checks: result.rows.map(toUptimeCheckDto),
      total: result.total,
      page: options.page,
      limit: options.limit,
      totalPages: Math.max(1, Math.ceil(result.total / options.limit)),
    };
  });

  app.patch(
    '/api/uptime/settings',
    { preHandler: requireAuth, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request) => {
      const patch = parseInput(settingsSchema, request.body, 'Uptime settings');
      return monitor.updateSettings(patch);
    },
  );

  app.post(
    '/api/uptime/check',
    { preHandler: requireAuth, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async () => {
      return { check: await monitor.runNow() };
    },
  );
}
