import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { settings } from '../../db/schema.js';

export async function getSetting<T>(key: string): Promise<T | null> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  if (!row) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value: JSON.stringify(value), updatedAt: new Date() })
    .onDuplicateKeyUpdate({ set: { value: JSON.stringify(value), updatedAt: new Date() } });
}
