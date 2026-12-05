import { describe, expect, it } from 'vitest';
import { parseProcStat } from '../src/lib/process-identity.js';

describe('Linux /proc stat parsing', () => {
  it('parses a regular process line', () => {
    // 1..22 fields followed by 30+ more fields. Field 22 must be 123456.
    const raw =
      '4242 (node worker) S 1 4242 4242 0 -1 4194304 100 0 0 0 ' +
      '10 20 0 0 20 0 4 0 123456 999999 512 18446744073709551615';
    const stat = parseProcStat(raw, 4242);
    expect(stat).not.toBeNull();
    expect(stat?.pid).toBe(4242);
    expect(stat?.comm).toBe('node worker');
    expect(stat?.state).toBe('S');
    expect(stat?.ppid).toBe(1);
    expect(stat?.pgrp).toBe(4242);
    expect(stat?.startTimeTicks).toBe('123456');
    expect(stat?.cpuTicks).toBe(30);
  });

  it('handles names containing parentheses and spaces', () => {
    const raw =
      '9 (my (weird) proc) R 8 9 9 0 -1 0 0 0 0 0 1 2 0 0 20 0 1 0 77 0 1 0';
    const stat = parseProcStat(raw, 9);
    expect(stat?.comm).toBe('my (weird) proc');
    expect(stat?.startTimeTicks).toBe('77');
  });

  it('returns null for malformed content', () => {
    expect(parseProcStat('not a proc stat', 1)).toBeNull();
  });
});
