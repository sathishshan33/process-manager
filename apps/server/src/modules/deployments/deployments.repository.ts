import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { deployments, projects, type DeploymentRow } from '../../db/schema.js';
import type { DeploymentStatus } from '@process-manager/shared';

export async function insertDeployment(row: {
  id: string;
  projectId: string;
  branch: string;
  trigger: 'manual' | 'auto' | 'rollback';
  options: Record<string, unknown>;
}): Promise<void> {
  await db.insert(deployments).values({
    ...row,
    status: 'queued',
    options: JSON.stringify(row.options),
    startedAt: new Date(),
  });
}

export async function markDeploymentRunning(id: string): Promise<void> {
  await db.update(deployments).set({ status: 'running' }).where(eq(deployments.id, id));
}

export async function finishDeployment(
  id: string,
  input: {
    status: Exclude<DeploymentStatus, 'queued' | 'running'>;
    deploymentLogs: string;
    error: string | null;
    commitHash: string | null;
    commitMessage: string | null;
    completedAt: Date;
  },
): Promise<void> {
  await db.update(deployments).set(input).where(eq(deployments.id, id));
}

export async function getDeployment(id: string): Promise<DeploymentRow | null> {
  const [row] = await db.select().from(deployments).where(eq(deployments.id, id)).limit(1);
  return row ?? null;
}

export async function listDeployments(projectId: string, limit = 50): Promise<DeploymentRow[]> {
  return db
    .select()
    .from(deployments)
    .where(eq(deployments.projectId, projectId))
    .orderBy(desc(deployments.startedAt))
    .limit(limit);
}

export async function listRecentDeployments(limit = 8): Promise<
  Array<DeploymentRow & { projectName: string | null }>
> {
  const rows = await db
    .select({
      deployment: deployments,
      projectName: projects.name,
    })
    .from(deployments)
    .leftJoin(projects, eq(deployments.projectId, projects.id))
    .orderBy(desc(deployments.startedAt))
    .limit(limit);
  return rows.map((row) => ({ ...row.deployment, projectName: row.projectName }));
}

export async function countActiveDeployments(projectId: string): Promise<number> {
  const [row] = await db
    .select({ value: sql<number>`count(*)` })
    .from(deployments)
    .where(
      sql`${deployments.projectId} = ${projectId} AND ${deployments.status} IN ('queued','running')`,
    );
  return Number(row?.value ?? 0);
}
