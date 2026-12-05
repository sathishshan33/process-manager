import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { projectLogs, projects } from '../../db/schema.js';
import type { LogType } from '@process-manager/shared';

export interface NewLog {
  projectId: string;
  sessionId: string | null;
  logType: LogType;
  message: string;
  timestamp: Date;
}

export async function insertLogs(logs: NewLog[]): Promise<void> {
  if (logs.length === 0) return;
  await db.insert(projectLogs).values(logs);
}

export async function queryLogs(input: {
  projectId: string;
  limit: number;
  beforeId?: number;
  types?: LogType[];
  search?: string;
}): Promise<{
  rows: Array<typeof projectLogs.$inferSelect>;
  hasMore: boolean;
  nextCursor: string | null;
}> {
  const filters = [eq(projectLogs.projectId, input.projectId)];
  if (input.beforeId) filters.push(lt(projectLogs.id, input.beforeId));
  if (input.types && input.types.length > 0) {
    filters.push(inArray(projectLogs.logType, input.types));
  }
  if (input.search) {
    filters.push(sql`${projectLogs.message} LIKE ${`%${input.search.slice(0, 200)}%`}`);
  }
  const rows = await db
    .select()
    .from(projectLogs)
    .where(and(...filters))
    .orderBy(desc(projectLogs.id))
    .limit(input.limit + 1);
  const hasMore = rows.length > input.limit;
  const page = rows.slice(0, input.limit).reverse();
  return {
    rows: page,
    hasMore,
    nextCursor: hasMore && page.length > 0 ? String(page[0]?.id) : null,
  };
}

export async function queryRecentLogs(input: {
  limit: number;
  projectId?: string;
  beforeId?: number;
  types?: LogType[];
  search?: string;
}): Promise<{
  rows: Array<typeof projectLogs.$inferSelect & { projectName: string | null }>;
  hasMore: boolean;
  nextCursor: string | null;
}> {
  const filters = [];
  if (input.projectId) filters.push(eq(projectLogs.projectId, input.projectId));
  if (input.beforeId) filters.push(lt(projectLogs.id, input.beforeId));
  if (input.types && input.types.length > 0) {
    filters.push(inArray(projectLogs.logType, input.types));
  }
  if (input.search) {
    filters.push(sql`${projectLogs.message} LIKE ${`%${input.search.slice(0, 200)}%`}`);
  }
  const rows = await db
    .select({ log: projectLogs, projectName: projects.name })
    .from(projectLogs)
    .leftJoin(projects, eq(projectLogs.projectId, projects.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(projectLogs.id))
    .limit(input.limit + 1);
  const hasMore = rows.length > input.limit;
  const page = rows.slice(0, input.limit).reverse();
  return {
    rows: page.map((row) => ({ ...row.log, projectName: row.projectName })),
    hasMore,
    nextCursor: hasMore && page.length > 0 ? String(page[0]?.log.id) : null,
  };
}

export async function exportLogs(input: {
  projectId: string;
  types?: LogType[];
  search?: string;
  limit?: number;
}): Promise<Array<typeof projectLogs.$inferSelect>> {
  const filters = [eq(projectLogs.projectId, input.projectId)];
  if (input.types && input.types.length > 0) {
    filters.push(inArray(projectLogs.logType, input.types));
  }
  if (input.search) {
    filters.push(sql`${projectLogs.message} LIKE ${`%${input.search.slice(0, 200)}%`}`);
  }
  return db
    .select()
    .from(projectLogs)
    .where(and(...filters))
    .orderBy(desc(projectLogs.id))
    .limit(input.limit ?? 20_000);
}

export async function deleteOldLogs(projectId: string, olderThan: Date): Promise<void> {
  await db
    .delete(projectLogs)
    .where(and(eq(projectLogs.projectId, projectId), lt(projectLogs.timestamp, olderThan)));
}

export async function deleteAllLogs(projectId: string): Promise<void> {
  await db.delete(projectLogs).where(eq(projectLogs.projectId, projectId));
}
