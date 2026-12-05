import { realpath, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { config, expandHome } from '../config.js';
import { ValidationError } from './errors.js';

export function isPathInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** Normalize a project directory and reject anything outside PROCESS_MANAGER_PROJECTS_ROOT. */
export async function validateProjectDirectory(input: string): Promise<string> {
  if (!input || !input.trim()) throw new ValidationError('Installation directory is required');
  if (input.includes('\0')) throw new ValidationError('Installation directory is invalid');

  const expanded = expandHome(input);
  const root = path.resolve(config.projectsRoot);
  const target = path.resolve(expanded);

  if (!isPathInside(target, root)) {
    throw new ValidationError(
      `Installation directory must be inside ${root}. Process-manager refuses to manage files outside its projects root.`,
    );
  }

  // The parent may not exist yet. Validate the closest existing ancestor's real
  // path so a symlink cannot redirect the project outside the root.
  let ancestor = target;
  while (true) {
    try {
      const info = await stat(ancestor);
      if (!info.isDirectory()) {
        throw new ValidationError(`Installation directory parent is not a directory: ${ancestor}`);
      }
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const parent = path.dirname(ancestor);
      if (parent === ancestor) break;
      ancestor = parent;
    }
  }

  try {
    const realAncestor = await realpath(ancestor);
    const realRoot = await realpath(root).catch(async () => {
      await mkdir(root, { recursive: true, mode: 0o750 });
      return realpath(root);
    });
    if (realAncestor !== realRoot && !isPathInside(realAncestor, realRoot)) {
      throw new ValidationError(
        `Installation directory resolves outside ${realRoot} through a symlink.`,
      );
    }
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError(`Unable to validate installation directory: ${(error as Error).message}`);
  }

  return target;
}

export function normalizeBranch(branch: string): string {
  const value = branch.trim();
  if (!value) throw new ValidationError('Branch is required');
  if (
    value.startsWith('-') ||
    value.includes('..') ||
    value.includes('~') ||
    value.includes('^') ||
    value.includes(':') ||
    value.includes('\\') ||
    value.includes(' ') ||
    value.includes('\0') ||
    value.endsWith('.lock')
  ) {
    throw new ValidationError('Branch name contains invalid characters');
  }
  return value;
}

export function normalizePort(port: number | null | undefined): number | null {
  if (port === null || port === undefined) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ValidationError('Port must be an integer between 1 and 65535');
  }
  return port;
}
