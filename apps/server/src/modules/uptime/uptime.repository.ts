import { and, asc, count, desc, eq, gte, lte, sql } from 'drizzle-orm';
import type { UptimeCheckDto, UptimeNetworkState } from '@server-manager/shared';
import { db } from '../../db/client.js';
import { uptimeChecks, type UptimeCheckRow } from '../../db/schema.js';

export interface NewUptimeCheck {
  checkedAt: Date;
  network: UptimeNetworkState;
  responseTimeMs: number | null;
  error: string | null;
  intervalSeconds: number;
}

export function toUptimeCheckDto(row: UptimeCheckRow): UptimeCheckDto {
  return {
    id: row.id,
    checkedAt: row.checkedAt.toISOString(),
    network: row.network,
    responseTimeMs: row.responseTimeMs,
    error: row.error,
    intervalSeconds: row.intervalSeconds,
  };
}

export async function insertUptimeCheck(input: NewUptimeCheck): Promise<UptimeCheckRow> {
  const result = await db.insert(uptimeChecks).values(input);
  const id = Number(result[0]?.insertId);
  const [row] = await db.select().from(uptimeChecks).where(eq(uptimeChecks.id, id)).limit(1);
  if (!row) throw new Error('Failed to read inserted uptime check');
  return row;
}

export async function getLatestUptimeCheck(): Promise<UptimeCheckRow | null> {
  const [row] = await db
    .select()
    .from(uptimeChecks)
    .orderBy(desc(uptimeChecks.checkedAt), desc(uptimeChecks.id))
    .limit(1);
  return row ?? null;
}

export async function getLatestSuccessfulUptimeCheck(): Promise<UptimeCheckRow | null> {
  const [row] = await db
    .select()
    .from(uptimeChecks)
    .where(eq(uptimeChecks.network, 'ok'))
    .orderBy(desc(uptimeChecks.checkedAt), desc(uptimeChecks.id))
    .limit(1);
  return row ?? null;
}

export async function countUptimeChecks(): Promise<number> {
  const [row] = await db.select({ value: count() }).from(uptimeChecks);
  return Number(row?.value ?? 0);
}

export async function listUptimeChecksBetween(
  from: Date,
  to: Date,
): Promise<UptimeCheckRow[]> {
  return db
    .select()
    .from(uptimeChecks)
    .where(and(gte(uptimeChecks.checkedAt, from), lte(uptimeChecks.checkedAt, to)))
    .orderBy(asc(uptimeChecks.checkedAt), asc(uptimeChecks.id));
}

export async function queryUptimeHistory(input: {
  from: Date;
  to: Date;
  page: number;
  limit: number;
}): Promise<{ rows: UptimeCheckRow[]; total: number }> {
  const filters = and(
    gte(uptimeChecks.checkedAt, input.from),
    lte(uptimeChecks.checkedAt, input.to),
  );
  const [countRow] = await db
    .select({ value: sql<number>`count(*)` })
    .from(uptimeChecks)
    .where(filters);
  const rows = await db
    .select()
    .from(uptimeChecks)
    .where(filters)
    .orderBy(desc(uptimeChecks.checkedAt), desc(uptimeChecks.id))
    .limit(input.limit)
    .offset((input.page - 1) * input.limit);
  return { rows, total: Number(countRow?.value ?? 0) };
}
