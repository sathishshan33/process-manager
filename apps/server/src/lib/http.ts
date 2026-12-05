import type { z } from 'zod';
import { ValidationError } from './errors.js';

export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
  label = 'Request',
): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      `${label} is invalid`,
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export function parseLogTypes(value: unknown): Array<'stdout' | 'stderr' | 'system'> | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const allowed = new Set(['stdout', 'stderr', 'system']);
  const types = value
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is 'stdout' | 'stderr' | 'system' => allowed.has(item));
  return types.length > 0 ? types : undefined;
}
