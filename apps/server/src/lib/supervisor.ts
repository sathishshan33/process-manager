/**
 * Minimal detached runner used for one-shot Git and build commands.
 * Application processes are supervised by ProcessManager instead.
 */
export interface RunResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

import { spawn } from 'node:child_process';
import { AppError, errorMessage } from './errors.js';
import { actionQueue } from './async-queue.js';

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxOutputBytes?: number;
  onStdout?: (chunk: string) => void;
  onStderr?: (chunk: string) => void;
  /** Resolve instead of throwing for non-zero exits. */
  allowFailure?: boolean;
}

export async function runProcess(
  file: string,
  args: string[],
  options: RunOptions = {},
): Promise<RunResult> {
  const maxOutputBytes = options.maxOutputBytes ?? 512 * 1024;
  const timeoutMs = options.timeoutMs ?? 300_000;

  return await new Promise<RunResult>((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let killedByTimeout = false;

    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (result.code === 0 || options.allowFailure) resolve(result);
      else {
        reject(
          new AppError(
            `${file} exited with code ${result.code ?? result.signal ?? 'unknown'}${
              result.stderr.trim() ? `: ${result.stderr.trim().split('\n').slice(-3).join(' ')}` : ''
            }`,
            { statusCode: 500, code: killedByTimeout ? 'command_timeout' : 'command_failed' },
          ),
        );
      }
    };

    const timer = setTimeout(() => {
      killedByTimeout = true;
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!settled) child.kill('SIGKILL');
      }, 2_000).unref();
    }, timeoutMs);
    timer.unref();

    child.stdout?.on('data', (data: Buffer) => {
      const chunk = data.toString('utf8');
      options.onStdout?.(chunk);
      if (stdout.length < maxOutputBytes) stdout += chunk.slice(0, maxOutputBytes - stdout.length);
    });
    child.stderr?.on('data', (data: Buffer) => {
      const chunk = data.toString('utf8');
      options.onStderr?.(chunk);
      if (stderr.length < maxOutputBytes) stderr += chunk.slice(0, maxOutputBytes - stderr.length);
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new AppError(`Failed to run ${file}: ${errorMessage(error)}`, { code: 'spawn_failed' }));
    });
    child.on('close', (code, signal) => finish({ code, signal, stdout, stderr }));
  });
}

export function queueAsync<T>(operation: () => Promise<T>): Promise<T> {
  return actionQueue.run(operation);
}
