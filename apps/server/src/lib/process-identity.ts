import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface ProcStat {
  pid: number;
  comm: string;
  state: string;
  ppid: number;
  pgrp: number;
  startTimeTicks: string;
  cpuTicks: number;
}

export interface ExpectedProcess {
  pid: number;
  processStartTime: string;
  sessionUuid: string;
  projectId: string;
}

export interface IdentityResult {
  alive: boolean;
  verified: boolean;
  reason: string;
}

export const isLinux = process.platform === 'linux';

/** Parse /proc/<pid>/stat without being confused by spaces or parentheses in comm. */
export function parseProcStat(content: string, pid: number): ProcStat | null {
  const closeParen = content.lastIndexOf(')');
  if (closeParen < 0) return null;
  const openParen = content.indexOf('(');
  if (openParen < 0) return null;
  const comm = content.slice(openParen + 1, closeParen);
  const rest = content.slice(closeParen + 2).trim().split(/\s+/);
  // rest[0] = state (field 3); field 22 => rest[19]
  const state = rest[0];
  const ppid = Number(rest[1]);
  const pgrp = Number(rest[2]);
  const startTimeTicks = rest[19];
  const utime = Number(rest[11]);
  const stime = Number(rest[12]);
  if (!state || !Number.isFinite(ppid) || !Number.isFinite(pgrp) || startTimeTicks === undefined) {
    return null;
  }
  return {
    pid,
    comm,
    state,
    ppid,
    pgrp,
    startTimeTicks,
    cpuTicks: (Number.isFinite(utime) ? utime : 0) + (Number.isFinite(stime) ? stime : 0),
  };
}

export async function readProcStat(pid: number): Promise<ProcStat | null> {
  try {
    const content = await readFile(`/proc/${pid}/stat`, 'utf8');
    return parseProcStat(content, pid);
  } catch {
    return null;
  }
}

export async function readProcessStartTime(pid: number): Promise<string> {
  if (isLinux) {
    const stat = await readProcStat(pid);
    if (stat) return stat.startTimeTicks;
  }
  return new Date().toISOString();
}

export async function readProcEnviron(pid: number): Promise<Record<string, string> | null> {
  try {
    const raw = await readFile(`/proc/${pid}/environ`);
    const env: Record<string, string> = {};
    for (const entry of raw.toString('utf8').split('\0')) {
      const index = entry.indexOf('=');
      if (index > 0) env[entry.slice(0, index)] = entry.slice(index + 1);
    }
    return env;
  } catch {
    return null;
  }
}

export function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * Prove a PID still belongs to a specific Process-manager process before signalling it.
 *
 * Linux requires the stored start-time tick, a matching loop iteration session
 * marker and a matching project marker. A bare PID is never trusted.
 */
export async function verifyProcess(expected: ExpectedProcess): Promise<IdentityResult> {
  const { pid } = expected;
  if (!isPidAlive(pid)) {
    return { alive: false, verified: false, reason: 'process is not alive' };
  }

  if (!isLinux) {
    // PID-reuse safe adoption is not available on non-Linux hosts. A running
    // child in this process can still be managed through its child handle.
    return {
      alive: true,
      verified: process.platform === 'win32' ? false : false,
      reason: 'safe process adoption requires Linux /proc',
    };
  }

  const stat = await readProcStat(pid);
  if (!stat) {
    return { alive: false, verified: false, reason: 'could not read process stat' };
  }
  if (stat.state === 'Z' || stat.state === 'X') {
    return { alive: false, verified: false, reason: 'process is a zombie' };
  }
  if (stat.startTimeTicks !== expected.processStartTime) {
    return {
      alive: true,
      verified: false,
      reason: 'PID start time does not match the stored process identity (possible PID reuse)',
    };
  }

  const environ = await readProcEnviron(pid);
  if (!environ) {
    return {
      alive: true,
      verified: false,
      reason: 'process environment is not readable; refusing to signal an unverified PID',
    };
  }
  if (environ.PROCESS_MANAGER_SESSION_ID !== expected.sessionUuid) {
    return {
      alive: true,
      verified: false,
      reason: 'process session marker does not match',
    };
  }
  if (environ.PROCESS_MANAGER_PROJECT_ID !== expected.projectId) {
    return {
      alive: true,
      verified: false,
      reason: 'process project marker does not match',
    };
  }
  if (stat.pgrp !== pid) {
    return {
      alive: true,
      verified: false,
      reason: 'process is no longer the leader of its managed process group',
    };
  }

  return { alive: true, verified: true, reason: 'identity verified' };
}

/**
 * Send a signal only after verifying identity. Uses the process group so app
 * subprocesses are included. On Linux a detached child is its own group leader.
 */
export async function signalVerifiedProcess(
  expected: ExpectedProcess,
  signal: NodeJS.Signals,
): Promise<{ sent: boolean; reason: string }> {
  const identity = await verifyProcess(expected);
  if (!identity.verified) {
    return { sent: false, reason: identity.reason };
  }

  try {
    if (isLinux) {
      process.kill(-expected.pid, signal);
    } else {
      await killWindowsTree(expected.pid);
    }
    return { sent: true, reason: 'signal sent' };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ESRCH') return { sent: false, reason: 'process already exited' };
    return {
      sent: false,
      reason: `failed to signal process: ${(error as Error).message}`,
    };
  }
}

async function killWindowsTree(pid: number): Promise<void> {
  await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], {
    windowsHide: true,
    timeout: 10_000,
  });
}

export async function waitForExit(pid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return !isPidAlive(pid);
}
