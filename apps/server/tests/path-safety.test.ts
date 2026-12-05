import { mkdir, mkdtemp, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { isPathInside, normalizeBranch, normalizePort, validateProjectDirectory } from '../src/lib/paths.js';
import { ValidationError } from '../src/lib/errors.js';

describe('path and input safety', () => {
  it('detects paths outside the projects root', () => {
    expect(isPathInside('/root/Server/app', '/root/Server')).toBe(true);
    expect(isPathInside('/root/Server', '/root/Server')).toBe(false);
    expect(isPathInside('/root/Server/../etc', '/root/Server')).toBe(false);
    expect(isPathInside('/root/Servers/app', '/root/Server')).toBe(false);
  });

  it('rejects directories outside PROCESS_MANAGER_PROJECTS_ROOT', async () => {
    await expect(validateProjectDirectory(path.join(os.homedir(), 'outside-process-manager'))).rejects.toThrow(
      ValidationError,
    );
  });

  it('accepts a child directory inside the projects root', async () => {
    await mkdir(config.projectsRoot, { recursive: true });
    const root = await mkdtemp(path.join(config.projectsRoot, 'app-'));
    const target = path.join(root, 'nested');
    await expect(validateProjectDirectory(target)).resolves.toBe(target);
  });

  it('rejects symlink escapes', async () => {
    await mkdir(config.projectsRoot, { recursive: true });
    const root = await mkdtemp(path.join(config.projectsRoot, 'link-'));
    const outside = await mkdtemp(path.join(os.tmpdir(), 'process-manager-outside-'));
    const link = path.join(root, 'escape');
    await symlink(outside, link, 'junction');
    await expect(validateProjectDirectory(path.join(link, 'app'))).rejects.toThrow(ValidationError);
  });

  it('rejects dangerous branch names', () => {
    expect(() => normalizeBranch('-danger')).toThrow(ValidationError);
    expect(() => normalizeBranch('main..backup')).toThrow(ValidationError);
    expect(() => normalizeBranch('main with space')).toThrow(ValidationError);
    expect(normalizeBranch('feature/process-manager-1')).toBe('feature/process-manager-1');
  });

  it('validates ports', () => {
    expect(normalizePort(3000)).toBe(3000);
    expect(normalizePort(null)).toBe(null);
    expect(() => normalizePort(0)).toThrow(ValidationError);
    expect(() => normalizePort(70_000)).toThrow(ValidationError);
  });
});
