import { describe, expect, it } from 'vitest';
import { effectiveCpuQuotaPercent } from '@server-manager/shared';
import {
  formatCpuMax,
  normalizeResourceLimits,
  parseCpuMax,
  parseMemoryMax,
  parseSelfCgroup,
  resolveCgroupBase,
} from '../src/lib/resource-limits.js';
import { ValidationError } from '../src/lib/errors.js';

const MB = 1024 * 1024;

describe('resource limit validation', () => {
  it('treats empty input as unlimited', () => {
    expect(normalizeResourceLimits(null)).toBeNull();
    expect(normalizeResourceLimits(undefined)).toBeNull();
    expect(normalizeResourceLimits({ cpuCores: null, memoryMaxBytes: null })).toBeNull();
  });

  it('defaults the per-core ceiling to 100% when only cores are given', () => {
    expect(normalizeResourceLimits({ cpuCores: 2 })).toEqual({
      cpuCores: 2,
      cpuPerCorePercent: 100,
      memoryMaxBytes: null,
    });
  });

  it('accepts fractional cores and converts them to a quota', () => {
    const limits = normalizeResourceLimits({ cpuCores: 0.5, cpuPerCorePercent: 50 });
    expect(limits).toEqual({ cpuCores: 0.5, cpuPerCorePercent: 50, memoryMaxBytes: null });
    expect(effectiveCpuQuotaPercent(limits)).toBe(25);
  });

  it('computes the effective quota from cores and per-core ceiling', () => {
    const limits = { cpuCores: 2, cpuPerCorePercent: 80, memoryMaxBytes: null };
    expect(effectiveCpuQuotaPercent(limits)).toBe(160);
    expect(formatCpuMax(limits)).toBe('160000 100000');
  });

  it('writes unlimited CPU as max', () => {
    expect(formatCpuMax({ cpuCores: null, cpuPerCorePercent: null, memoryMaxBytes: 512 * MB })).toBe(
      'max 100000',
    );
  });

  it('keeps memory-only limits valid', () => {
    expect(normalizeResourceLimits({ memoryMaxBytes: 512 * MB })).toEqual({
      cpuCores: null,
      cpuPerCorePercent: null,
      memoryMaxBytes: 512 * MB,
    });
  });

  it.each([
    [{ cpuCores: 0.01 }, /CPU cores must be between/],
    [{ cpuCores: 1000 }, /CPU cores must be between/],
    [{ cpuPerCorePercent: 50 }, /core budget/],
    [{ cpuCores: 1, cpuPerCorePercent: 0 }, /whole number between 1 and 100/],
    [{ cpuCores: 1, cpuPerCorePercent: 150 }, /whole number between 1 and 100/],
    [{ cpuCores: 0.1, cpuPerCorePercent: 5 }, /at least 1% of a core/],
    [{ memoryMaxBytes: 1024 }, /at least 16 MB/],
    [{ memoryMaxBytes: 2 * 1024 ** 4 }, /at most 1 TB/],
  ])('rejects invalid limits %j', (input, message) => {
    expect(() => normalizeResourceLimits(input)).toThrow(ValidationError);
    expect(() => normalizeResourceLimits(input)).toThrow(message);
  });
});

describe('cgroup parsing', () => {
  it('extracts the unified hierarchy path', () => {
    const raw = [
      '0::/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service/control',
      '1:name=systemd:/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service/control',
    ].join('\n');
    expect(parseSelfCgroup(raw)).toBe(
      '/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service/control',
    );
  });

  it('returns null when only cgroup v1 hierarchies exist', () => {
    expect(parseSelfCgroup('12:cpuset:/\n4:cpu,cpuacct:/')).toBeNull();
  });

  it('moves from the delegated subgroup to the unit cgroup', () => {
    expect(
      resolveCgroupBase(
        '/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service/control',
      ),
    ).toBe('/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service');
    expect(
      resolveCgroupBase(
        '/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service',
      ),
    ).toBe('/user.slice/user-1000.slice/user@1000.service/app.slice/server-manager.service');
  });

  it('parses cpu.max back into a percentage', () => {
    expect(parseCpuMax('160000 100000\n')).toBe(160);
    expect(parseCpuMax('50000 100000')).toBe(50);
    expect(parseCpuMax('max 100000')).toBeNull();
  });

  it('parses memory.max back into bytes', () => {
    expect(parseMemoryMax(`${512 * MB}\n`)).toBe(512 * MB);
    expect(parseMemoryMax('max')).toBeNull();
  });
});
