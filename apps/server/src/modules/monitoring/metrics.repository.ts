import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { resourceSamples } from '../../db/schema.js';
import type { MetricSample } from '@process-manager/shared';

export async function insertSamples(
  samples: Array<{
    projectId: string;
    cpuPercent: number;
    memoryBytes: number;
    processCount: number;
    sampledAt: Date;
  }>,
): Promise<void> {
  if (samples.length === 0) return;
  await db.insert(resourceSamples).values(samples);
}

export async function getProjectSamples(
  projectId: string,
  since: Date,
  limit = 500,
): Promise<MetricSample[]> {
  const rows = await db
    .select()
    .from(resourceSamples)
    .where(and(eq(resourceSamples.projectId, projectId), gte(resourceSamples.sampledAt, since)))
    .orderBy(asc(resourceSamples.sampledAt))
    .limit(limit);
  return rows.map((row) => ({
    timestamp: row.sampledAt.toISOString(),
    cpuPercent: row.cpuPercent,
    memoryBytes: Number(row.memoryBytes),
    processCount: row.processCount,
  }));
}

export async function deleteSamplesOlderThan(date: Date): Promise<void> {
  await db.delete(resourceSamples).where(lt(resourceSamples.sampledAt, date));
}
