import {
  RESOURCE_LIMIT_BOUNDS,
  effectiveCpuQuotaMicros,
  type ResourceLimits,
  type ResourceLimitInput,
} from '@server-manager/shared';
import { ValidationError } from './errors.js';

/** Must match DelegateSubgroup= in deploy/server-manager.service. */
export const DELEGATED_SUBGROUP = 'control';
export const CGROUP_ROOT = '/sys/fs/cgroup';
export const CPU_PERIOD_US = 100_000;

/**
 * Validate and normalize resource-limit input. Passing null/undefined (or an
 * object with every field null) clears the limit and returns null.
 */
export function normalizeResourceLimits(
  input: ResourceLimitInput | null | undefined,
): ResourceLimits | null {
  if (!input) return null;
  const rawCores = input.cpuCores ?? null;
  const rawPerCore = input.cpuPerCorePercent ?? null;
  const rawMemory = input.memoryMaxBytes ?? null;
  if (rawCores === null && rawPerCore === null && rawMemory === null) return null;

  let cpuCores: number | null = null;
  if (rawCores !== null) {
    if (!Number.isFinite(rawCores)) {
      throw new ValidationError('CPU cores must be a number');
    }
    if (rawCores < RESOURCE_LIMIT_BOUNDS.minCpuCores || rawCores > RESOURCE_LIMIT_BOUNDS.maxCpuCores) {
      throw new ValidationError(
        `CPU cores must be between ${RESOURCE_LIMIT_BOUNDS.minCpuCores} and ${RESOURCE_LIMIT_BOUNDS.maxCpuCores}`,
      );
    }
    cpuCores = Math.round(rawCores * 100) / 100;
  }

  let cpuPerCorePercent: number | null = null;
  if (rawPerCore !== null) {
    if (cpuCores === null) {
      throw new ValidationError('Set a CPU core budget before configuring a per-core ceiling');
    }
    if (!Number.isInteger(rawPerCore) || rawPerCore < 1 || rawPerCore > 100) {
      throw new ValidationError('Per-core CPU ceiling must be a whole number between 1 and 100');
    }
    cpuPerCorePercent = rawPerCore;
  } else if (cpuCores !== null) {
    cpuPerCorePercent = 100;
  }

  if (cpuCores !== null && cpuPerCorePercent !== null) {
    const effectivePercent = cpuCores * cpuPerCorePercent;
    if (effectivePercent < 1) {
      throw new ValidationError(
        'CPU budget must be at least 1% of a core (cores × per-core ceiling)',
      );
    }
  }

  let memoryMaxBytes: number | null = null;
  if (rawMemory !== null) {
    if (!Number.isFinite(rawMemory)) {
      throw new ValidationError('Memory limit must be a number of bytes');
    }
    if (rawMemory < RESOURCE_LIMIT_BOUNDS.minMemoryBytes) {
      throw new ValidationError('Memory limit must be at least 16 MB');
    }
    if (rawMemory > RESOURCE_LIMIT_BOUNDS.maxMemoryBytes) {
      throw new ValidationError('Memory limit must be at most 1 TB');
    }
    memoryMaxBytes = Math.round(rawMemory);
  }

  return { cpuCores, cpuPerCorePercent, memoryMaxBytes };
}

/** Project row -> configured limits (null when every limit is unset). */
export function resourceLimitsFromRow(row: {
  cpuMaxCores: number | null;
  cpuMaxPercentPerCore: number | null;
  memoryMaxBytes: number | null;
}): ResourceLimits | null {
  if (
    row.cpuMaxCores === null &&
    row.cpuMaxPercentPerCore === null &&
    row.memoryMaxBytes === null
  ) {
    return null;
  }
  return {
    cpuCores: row.cpuMaxCores,
    cpuPerCorePercent: row.cpuMaxPercentPerCore,
    memoryMaxBytes: row.memoryMaxBytes,
  };
}

/** Extract the unified-hierarchy path from /proc/self/cgroup ("0::/path"). */
export function parseSelfCgroup(raw: string): string | null {
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const firstSeparator = trimmed.indexOf(':');
    const secondSeparator = trimmed.indexOf(':', firstSeparator + 1);
    if (firstSeparator < 0 || secondSeparator < 0) continue;
    const hierarchy = trimmed.slice(0, firstSeparator);
    const controllers = trimmed.slice(firstSeparator + 1, secondSeparator);
    const cgroupPath = trimmed.slice(secondSeparator + 1);
    if (hierarchy === '0' && controllers === '' && cgroupPath.startsWith('/')) {
      return cgroupPath;
    }
  }
  return null;
}

/**
 * The daemon runs in `.../server-manager.service/control` when the unit sets
 * DelegateSubgroup=control. Limits live in the parent unit cgroup, which must
 * stay free of processes so controllers can be enabled.
 */
export function resolveCgroupBase(
  selfCgroupPath: string,
  subgroup: string = DELEGATED_SUBGROUP,
): string {
  const normalized = selfCgroupPath.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash <= 0) return normalized;
  const base = normalized.slice(lastSlash + 1);
  const parent = normalized.slice(0, lastSlash);
  return base === subgroup ? parent : normalized;
}

/** Value written to cgroup v2 `cpu.max` for a configured budget. */
export function formatCpuMax(limits: ResourceLimits | null): string {
  const micros = effectiveCpuQuotaMicros(limits);
  if (micros === null) return `max ${CPU_PERIOD_US}`;
  return `${micros} ${CPU_PERIOD_US}`;
}

/** Inverse of formatCpuMax for display when adopting an existing process. */
export function parseCpuMax(raw: string): number | null {
  const [quota, period] = raw.trim().split(/\s+/);
  if (!quota || quota === 'max') return null;
  const quotaMicros = Number(quota);
  const periodMicros = period ? Number(period) : CPU_PERIOD_US;
  if (!Number.isFinite(quotaMicros) || !Number.isFinite(periodMicros) || periodMicros <= 0) {
    return null;
  }
  return Math.round((quotaMicros / periodMicros) * 100 * 10) / 10;
}

export function parseMemoryMax(raw: string): number | null {
  const value = raw.trim();
  if (!value || value === 'max') return null;
  const bytes = Number(value);
  return Number.isFinite(bytes) && bytes > 0 ? bytes : null;
}
