import { mkdir, readFile, readdir, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  effectiveCpuQuotaPercent,
  type AppliedResourceLimits,
  type ResourceControlStatus,
  type ResourceLimits,
} from '@server-manager/shared';
import { config } from '../config.js';
import { errorMessage } from './errors.js';
import { logger } from './logger.js';
import { isLinux } from './process-identity.js';
import {
  CGROUP_ROOT,
  formatCpuMax,
  parseCpuMax,
  parseMemoryMax,
  parseSelfCgroup,
  resolveCgroupBase,
} from './resource-limits.js';

const APPS_DIRECTORY = 'apps';
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ApplyLimitsResult =
  | { applied: true; limits: AppliedResourceLimits | null }
  | { applied: false; reason: string };

/**
 * Descendants that exist before the root process is migrated would stay in the
 * daemon's cgroup and escape the limit, so collect and move the whole tree.
 * Processes forked after the root migration inherit the project cgroup.
 */
async function listDescendantPids(rootPid: number): Promise<number[]> {
  let entries: string[];
  try {
    entries = await readdir('/proc');
  } catch {
    return [];
  }
  const parents = new Map<number, number>();
  await Promise.all(
    entries
      .filter((entry) => /^\d+$/.test(entry))
      .map(async (entry) => {
        const pid = Number(entry);
        try {
          const stat = await readFile(`/proc/${pid}/stat`, 'utf8');
          const closeParen = stat.lastIndexOf(')');
          if (closeParen < 0) return;
          const rest = stat.slice(closeParen + 2).trim().split(/\s+/);
          const ppid = Number(rest[1]);
          if (Number.isFinite(ppid)) parents.set(pid, ppid);
        } catch {
          // The process vanished while scanning; ignore it.
        }
      }),
  );
  const children = new Map<number, number[]>();
  for (const [pid, ppid] of parents) {
    const list = children.get(ppid);
    if (list) list.push(pid);
    else children.set(ppid, [pid]);
  }
  const result: number[] = [];
  const queue = [rootPid];
  const seen = new Set<number>([rootPid]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) continue;
    for (const child of children.get(current) ?? []) {
      if (seen.has(child)) continue;
      seen.add(child);
      result.push(child);
      queue.push(child);
    }
  }
  return result;
}

function explainCgroupError(error: unknown): string {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') {
    return 'the daemon cgroup is not delegated to this user; set Delegate=yes and DelegateSubgroup=control in the systemd unit';
  }
  if (code === 'EBUSY') {
    return 'the daemon cgroup still contains processes; set DelegateSubgroup=control in the systemd unit so the daemon runs in a leaf cgroup';
  }
  if (code === 'ENOENT') {
    return 'cgroup v2 is not available at /sys/fs/cgroup';
  }
  return errorMessage(error);
}

/**
 * Applies per-project CPU and memory limits through cgroup v2.
 *
 * The daemon itself must run inside a delegated systemd unit
 * (`Delegate=yes`, `DelegateSubgroup=control`) so that the unit cgroup is an
 * empty internal node whose controllers we may hand to child cgroups. Each
 * project gets a reusable `apps/<projectId>` cgroup.
 */
export class CgroupResourceControl {
  private statusValue: ResourceControlStatus = {
    available: false,
    mechanism: 'none',
    reason: 'resource control has not been initialized',
    basePath: null,
  };
  private basePath: string | null = null;

  getStatus(): ResourceControlStatus {
    return this.statusValue;
  }

  async initialize(): Promise<ResourceControlStatus> {
    if (config.resourceLimitsMode === 'off') {
      this.statusValue = {
        available: false,
        mechanism: 'none',
        reason: 'resource limits are disabled by SERVER_MANAGER_RESOURCE_LIMITS=off',
        basePath: null,
      };
      return this.statusValue;
    }
    if (!isLinux) {
      this.statusValue = {
        available: false,
        mechanism: 'none',
        reason: 'resource limits require Linux cgroup v2; this host is not Linux',
        basePath: null,
      };
      return this.statusValue;
    }

    try {
      const raw = await readFile('/proc/self/cgroup', 'utf8');
      const selfPath = parseSelfCgroup(raw);
      if (!selfPath) {
        throw new Error('the unified cgroup v2 hierarchy was not found in /proc/self/cgroup');
      }
      const base = path.posix.join(CGROUP_ROOT, resolveCgroupBase(selfPath));
      const controllers = await readFile(path.join(base, 'cgroup.controllers'), 'utf8');
      const availableControllers = new Set(controllers.split(/\s+/).filter(Boolean));
      for (const required of ['cpu', 'memory']) {
        if (!availableControllers.has(required)) {
          throw new Error(`the ${required} controller is not available in ${base}`);
        }
      }

      const subtreeFile = path.join(base, 'cgroup.subtree_control');
      const subtree = new Set((await readFile(subtreeFile, 'utf8')).split(/\s+/).filter(Boolean));
      if (!subtree.has('cpu') || !subtree.has('memory')) {
        await writeFile(subtreeFile, '+cpu +memory', 'utf8');
      }
      await mkdir(path.join(base, APPS_DIRECTORY), { recursive: true });

      this.basePath = base;
      this.statusValue = {
        available: true,
        mechanism: 'cgroup2',
        reason: null,
        basePath: base,
      };
      logger.info({ basePath: base }, 'cgroup v2 resource control is active');
    } catch (error) {
      const reason = explainCgroupError(error);
      this.statusValue = {
        available: false,
        mechanism: 'none',
        reason,
        basePath: null,
      };
      this.basePath = null;
      logger.warn({ err: error }, `resource limits are not enforced: ${reason}`);
    }
    return this.statusValue;
  }

  /**
   * Move `pid` into its project cgroup and write the configured limits.
   * Never throws: a failure is reported so the application can still start.
   */
  async apply(
    projectId: string,
    limits: ResourceLimits | null,
    pid: number,
  ): Promise<ApplyLimitsResult> {
    if (!this.basePath || !this.statusValue.available) {
      return { applied: false, reason: this.statusValue.reason ?? 'cgroup v2 is unavailable' };
    }
    if (!PROJECT_ID_PATTERN.test(projectId)) {
      return { applied: false, reason: 'invalid project id for cgroup path' };
    }
    if (!limits || (limits.cpuCores === null && limits.memoryMaxBytes === null)) {
      return { applied: true, limits: null };
    }

    const directory = path.join(this.basePath, APPS_DIRECTORY, projectId);
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, 'cpu.max'), `${formatCpuMax(limits)}\n`, 'utf8');
      await writeFile(
        path.join(directory, 'memory.max'),
        limits.memoryMaxBytes === null ? 'max\n' : `${limits.memoryMaxBytes}\n`,
        'utf8',
      );
      // A hard memory ceiling should not be evadable by swapping. Reset the
      // swap setting when the project is memory-unlimited again.
      await writeFile(
        path.join(directory, 'memory.swap.max'),
        limits.memoryMaxBytes === null ? 'max\n' : '0\n',
        'utf8',
      ).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
      });

      const procsFile = path.join(directory, 'cgroup.procs');
      const descendants = await listDescendantPids(pid);
      await writeFile(procsFile, `${pid}\n`, 'utf8');
      for (const descendant of descendants) {
        // A descendant may exit between the scan and the write; that is fine.
        await writeFile(procsFile, `${descendant}\n`, 'utf8').catch(() => undefined);
      }
      const members = await readFile(procsFile, 'utf8');
      if (!members.split(/\s+/).includes(String(pid))) {
        throw new Error(`PID ${pid} did not move into ${directory}`);
      }
      return {
        applied: true,
        limits: {
          cpuQuotaPercent: effectiveCpuQuotaPercent(limits),
          memoryMaxBytes: limits.memoryMaxBytes,
        },
      };
    } catch (error) {
      const reason = explainCgroupError(error);
      logger.warn({ err: error, projectId, pid }, `could not apply resource limits: ${reason}`);
      await rmdir(directory).catch(() => undefined);
      return { applied: false, reason };
    }
  }

  /** Remove an empty per-project cgroup. Safe to call at any time. */
  async release(projectId: string): Promise<void> {
    if (!this.basePath || !PROJECT_ID_PATTERN.test(projectId)) return;
    await rmdir(path.join(this.basePath, APPS_DIRECTORY, projectId)).catch(() => undefined);
  }

  /**
   * Read back the limits of an adopted process from its own cgroup, so a
   * daemon restart does not lose track of what is enforced.
   */
  async inspect(pid: number): Promise<AppliedResourceLimits | null> {
    if (!this.basePath) return null;
    try {
      const raw = await readFile(`/proc/${pid}/cgroup`, 'utf8');
      const cgroupPath = parseSelfCgroup(raw);
      if (!cgroupPath) return null;
      const expectedPrefix = `${path.posix.relative(CGROUP_ROOT, this.basePath)}/${APPS_DIRECTORY}/`;
      const relative = cgroupPath.replace(/^\/+/, '');
      if (!relative.startsWith(expectedPrefix)) return null;
      const directory = path.posix.join(CGROUP_ROOT, cgroupPath);
      const [cpuRaw, memoryRaw] = await Promise.all([
        readFile(path.join(directory, 'cpu.max'), 'utf8'),
        readFile(path.join(directory, 'memory.max'), 'utf8'),
      ]);
      const cpuQuotaPercent = parseCpuMax(cpuRaw);
      const memoryMaxBytes = parseMemoryMax(memoryRaw);
      if (cpuQuotaPercent === null && memoryMaxBytes === null) return null;
      return { cpuQuotaPercent, memoryMaxBytes };
    } catch {
      return null;
    }
  }
}
