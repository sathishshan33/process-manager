import { readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import { isLinux } from './process-identity.js';

const CLOCK_TICKS = 100; // Linux USER_HZ is effectively always 100 for /proc.
const PAGE_SIZE = 4096;

export interface TreeMetrics {
  cpuPercent: number;
  memoryBytes: number;
  processCount: number;
}

interface ProcNode {
  pid: number;
  ppid: number;
  cpuTicks: number;
  rssBytes: number;
}

/** Sample CPU/memory for a set of process trees using /proc. Linux only. */
export class LinuxProcessSampler {
  private previous = new Map<number, number>();
  private previousSampleAt = Date.now();

  async sample(roots: number[]): Promise<Map<number, TreeMetrics>> {
    const result = new Map<number, TreeMetrics>();
    if (!isLinux) {
      for (const root of roots) {
        result.set(root, { cpuPercent: 0, memoryBytes: 0, processCount: 0 });
      }
      return result;
    }

    const nodes = await readAllProcesses();
    const now = Date.now();
    const elapsedSeconds = Math.max(0.05, (now - this.previousSampleAt) / 1000);
    const children = new Map<number, ProcNode[]>();
    for (const node of nodes.values()) {
      const list = children.get(node.ppid) ?? [];
      list.push(node);
      children.set(node.ppid, list);
    }

    const current = new Map<number, number>();
    for (const root of roots) {
      let cpuTicks = 0;
      let memoryBytes = 0;
      let processCount = 0;
      const stack = [root];
      const seen = new Set<number>();
      while (stack.length > 0) {
        const pid = stack.pop();
        if (pid === undefined || seen.has(pid)) continue;
        seen.add(pid);
        const node = nodes.get(pid);
        if (!node) continue;
        processCount += 1;
        memoryBytes += node.rssBytes;
        const previousTicks = this.previous.get(pid);
        const delta = previousTicks === undefined ? 0 : Math.max(0, node.cpuTicks - previousTicks);
        cpuTicks += delta;
        current.set(pid, node.cpuTicks);
        for (const child of children.get(pid) ?? []) stack.push(child.pid);
      }
      const cpuPercent = (cpuTicks / CLOCK_TICKS / elapsedSeconds) * 100;
      result.set(root, {
        cpuPercent: Math.round(cpuPercent * 10) / 10,
        memoryBytes,
        processCount,
      });
    }

    this.previous = current;
    this.previousSampleAt = now;
    return result;
  }
}

async function readAllProcesses(): Promise<Map<number, ProcNode>> {
  const nodes = new Map<number, ProcNode>();
  let entries: string[];
  try {
    entries = await readdir('/proc');
  } catch {
    return nodes;
  }
  await Promise.all(
    entries
      .filter((entry) => /^\d+$/.test(entry))
      .map(async (entry) => {
        const pid = Number(entry);
        try {
          const raw = await readFile(`/proc/${pid}/stat`, 'utf8');
          const closeParen = raw.lastIndexOf(')');
          if (closeParen < 0) return;
          const rest = raw.slice(closeParen + 2).trim().split(/\s+/);
          const ppid = Number(rest[1]);
          const utime = Number(rest[11]);
          const stime = Number(rest[12]);
          const rssPages = Number(rest[21]);
          if (!Number.isFinite(ppid)) return;
          nodes.set(pid, {
            pid,
            ppid,
            cpuTicks: (Number.isFinite(utime) ? utime : 0) + (Number.isFinite(stime) ? stime : 0),
            rssBytes: (Number.isFinite(rssPages) ? Math.max(0, rssPages) : 0) * PAGE_SIZE,
          });
        } catch {
          // Processes vanish between readdir and read; ignore.
        }
      }),
  );
  return nodes;
}

let previousCpu = os.cpus().map((cpu) => ({ ...cpu.times }));

export function systemCpuPercent(): number {
  const current = os.cpus().map((cpu) => ({ ...cpu.times }));
  let idleDelta = 0;
  let totalDelta = 0;
  for (let i = 0; i < current.length; i += 1) {
    const nowTimes = current[i];
    const before = previousCpu[i];
    if (!nowTimes || !before) continue;
    const nowTotal = nowTimes.user + nowTimes.nice + nowTimes.sys + nowTimes.irq + nowTimes.idle;
    const beforeTotal = before.user + before.nice + before.sys + before.irq + before.idle;
    idleDelta += nowTimes.idle - before.idle;
    totalDelta += nowTotal - beforeTotal;
  }
  previousCpu = current;
  if (totalDelta <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((1 - idleDelta / totalDelta) * 1000) / 10));
}

export function systemMetrics() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  return {
    cpuUsagePercent: systemCpuPercent(),
    cpuCores: os.cpus().length,
    memoryUsedBytes: used,
    memoryTotalBytes: total,
    memoryPercent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
    loadAverage: os.loadavg(),
    uptimeSeconds: os.uptime(),
    platform: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    nodeVersion: process.version,
  };
}
