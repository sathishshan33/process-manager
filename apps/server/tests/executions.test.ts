import { describe, expect, it } from 'vitest';
import {
  normalizeExecutions,
  parseExecutions,
  requireRunnerExecution,
  serializeExecutions,
} from '../src/modules/projects/executions.js';

describe('project executions', () => {
  it('fills ids and labels while preserving order', () => {
    const executions = normalizeExecutions([
      { command: 'npm ci' },
      { id: 'runner-id', label: 'Start', command: 'npm start', runner: true },
    ]);

    expect(executions).toHaveLength(2);
    expect(executions[0]).toMatchObject({
      label: 'Execution 1',
      command: 'npm ci',
      runner: false,
    });
    expect(executions[0]?.id).toBeTruthy();
    expect(executions[1]).toEqual({
      id: 'runner-id',
      label: 'Start',
      command: 'npm start',
      runner: true,
    });
  });

  it('rejects a pipeline without a runner', () => {
    expect(() => normalizeExecutions([{ command: 'npm ci' }])).toThrow(/runner/i);
  });

  it('rejects more than one runner', () => {
    expect(() =>
      normalizeExecutions([
        { command: 'npm ci', runner: true },
        { command: 'npm start', runner: true },
      ]),
    ).toThrow(/only one/i);
  });

  it('rejects empty commands and shell metacharacters', () => {
    expect(() => normalizeExecutions([{ command: '   ', runner: true }])).toThrow(
      /needs a command/i,
    );
    expect(() =>
      normalizeExecutions([{ command: 'npm ci && npm run build', runner: true }]),
    ).toThrow(/metacharacters/i);
  });

  it('round-trips a pipeline through storage', () => {
    const executions = normalizeExecutions([
      { command: 'node setup.js' },
      { label: 'Runner', command: 'node server.js', runner: true },
    ]);
    expect(parseExecutions(serializeExecutions(executions))).toEqual(executions);
  });

  it('returns the configured runner and fails when it is missing', () => {
    const executions = normalizeExecutions([
      { command: 'node setup.js' },
      { label: 'Runner', command: 'node server.js', runner: true },
    ]);
    expect(requireRunnerExecution(executions).command).toBe('node server.js');

    expect(() =>
      requireRunnerExecution([{ id: 'one', label: 'One', command: 'node setup.js', runner: false }]),
    ).toThrow(/no runner/i);
  });

  it('rejects malformed stored pipelines', () => {
    expect(() => parseExecutions('not json')).toThrow(/valid json/i);
    expect(() => parseExecutions('[]')).toThrow(/empty or malformed/i);
  });
});
