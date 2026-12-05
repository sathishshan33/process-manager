import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { LogType } from '@process-manager/shared';
import { parseInput, parseLogTypes } from '../../lib/http.js';
import { requireAuth } from '../auth/auth.service.js';
import { queryRecentLogs } from './logs.repository.js';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(300),
  beforeId: z.coerce.number().int().positive().optional(),
  projectId: z.string().uuid().optional(),
  types: z.string().optional(),
  search: z.string().max(200).optional(),
});

export async function registerLogRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/logs', { preHandler: requireAuth }, async (request) => {
    const query = parseInput(querySchema, request.query, 'Log query');
    const result = await queryRecentLogs({
      limit: query.limit,
      projectId: query.projectId,
      beforeId: query.beforeId,
      types: parseLogTypes(query.types),
      search: query.search,
    });
    return {
      logs: result.rows.map((row) => ({
        id: row.id,
        projectId: row.projectId,
        projectName: row.projectName,
        sessionId: row.sessionId,
        type: row.logType as LogType,
        message: row.message,
        timestamp: row.timestamp.toISOString(),
      })),
      nextCursor: result.nextCursor,
    };
  });
}
