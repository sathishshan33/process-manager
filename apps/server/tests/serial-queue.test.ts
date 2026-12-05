import { describe, expect, it } from 'vitest';
import { SerialQueue } from '../src/lib/async-queue.js';

describe('SerialQueue', () => {
  it('serializes operations and supports nested calls without deadlock', async () => {
    const queue = new SerialQueue();
    const events: string[] = [];

    const first = queue.run(async () => {
      events.push('first:start');
      await new Promise((resolve) => setTimeout(resolve, 25));
      await queue.run(async () => {
        events.push('nested');
      });
      events.push('first:end');
    });
    const second = queue.run(async () => {
      events.push('second:start');
    });

    await Promise.all([first, second]);
    expect(events).toEqual(['first:start', 'nested', 'first:end', 'second:start']);
  });

  it('continues the queue after a failure', async () => {
    const queue = new SerialQueue();
    await expect(
      queue.run(async () => {
        throw new Error('expected');
      }),
    ).rejects.toThrow('expected');
    await expect(queue.run(async () => 'ok')).resolves.toBe('ok');
  });
});
