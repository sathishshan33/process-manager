import { and, eq, lt } from 'drizzle-orm';
import type { AuthSession } from '../../types/internal.js';
import { db } from '../../db/client.js';
import { authSessions } from '../../db/schema.js';
import { newId } from '../../lib/crypto.js';

export async function createAuthSession(input: {
  tokenHash: string;
  username: string;
  expiresAt: Date;
}): Promise<void> {
  await db.insert(authSessions).values({
    id: newId(),
    tokenHash: input.tokenHash,
    username: input.username,
    expiresAt: input.expiresAt,
    lastSeenAt: new Date(),
  });
}

export async function findAuthSession(tokenHash: string): Promise<AuthSession | null> {
  const [row] = await db
    .select()
    .from(authSessions)
    .where(eq(authSessions.tokenHash, tokenHash))
    .limit(1);
  return row ?? null;
}

export async function touchAuthSession(tokenHash: string): Promise<void> {
  await db
    .update(authSessions)
    .set({ lastSeenAt: new Date() })
    .where(eq(authSessions.tokenHash, tokenHash));
}

export async function deleteAuthSession(tokenHash: string): Promise<void> {
  await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
}

export async function deleteExpiredAuthSessions(): Promise<void> {
  await db.delete(authSessions).where(lt(authSessions.expiresAt, new Date()));
}

export async function deleteSessionsForUser(username: string): Promise<void> {
  await db
    .delete(authSessions)
    .where(and(eq(authSessions.username, username), lt(authSessions.expiresAt, new Date())));
}
