import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Serializes lifecycle mutations (deploy/start/stop/restart) process-wide.
 * Nested calls made while a queued action is running are executed inline, so a
 * deployment can safely call processManager.stop()/start() without deadlocking.
 */
export class SerialQueue {
  private tail: Promise<void> = Promise.resolve();
  private readonly context = new AsyncLocalStorage<boolean>();

  async run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.context.getStore()) return operation();

    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;
    return this.context.run(true, async () => {
      try {
        return await operation();
      } finally {
        release();
      }
    });
  }
}

export const actionQueue = new SerialQueue();
