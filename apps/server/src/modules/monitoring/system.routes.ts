import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth/auth.service.js';
import { getSystemDetails } from './system-details.js';

export async function registerSystemRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/system',
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async () => getSystemDetails(),
  );

  // Whether hard CPU/memory limits can be enforced on this host.
  app.get(
    '/api/system/resource-control',
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async () => app.resourceControl.getStatus(),
  );
}
