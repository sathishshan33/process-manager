import { parseArgsStringToArgv } from 'string-argv';
import { ValidationError } from './errors.js';

const SHELL_METACHARACTERS = /[;&|<>`$()\r\n\0]/;

export interface ParsedCommand {
  file: string;
  args: string[];
  raw: string;
}

/**
 * Parse a user-defined command into an argv array without invoking a shell.
 *
 * Pipes, redirections, command chaining, substitutions and newlines are
 * rejected. This intentionally means users cannot express compound shell
 * one-liners: install/build/start are distinct project fields.
 */
export function parseCommand(raw: string, label = 'command'): ParsedCommand {
  const trimmed = raw.trim();
  if (!trimmed) throw new ValidationError(`${label} must not be empty`);

  if (SHELL_METACHARACTERS.test(trimmed)) {
    throw new ValidationError(
      `${label} contains shell metacharacters. Process-manager runs commands without a shell; remove ; & | < > \` $() or newlines and use separate fields where needed.`,
    );
  }

  let argv: string[];
  try {
    argv = parseArgsStringToArgv(trimmed);
  } catch {
    throw new ValidationError(`${label} could not be parsed. Check your quoting.`);
  }

  const file = argv[0];
  if (!file) throw new ValidationError(`${label} is missing an executable`);
  if (file.includes('\0') || file.includes('\n') || file.includes('\r')) {
    throw new ValidationError(`${label} contains invalid characters`);
  }

  return { file, args: argv.slice(1), raw: trimmed };
}

/** Validate a user-supplied command without storing it. */
export function assertValidCommand(raw: string | null | undefined, label: string): void {
  if (raw === null || raw === undefined || raw.trim() === '') return;
  parseCommand(raw, label);
}
