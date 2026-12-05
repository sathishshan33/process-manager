import { describe, expect, it } from 'vitest';
import { assertValidCommand, parseCommand } from '../src/lib/command.js';
import { ValidationError } from '../src/lib/errors.js';

describe('command parsing', () => {
  it('splits arguments without invoking a shell', () => {
    expect(parseCommand('node server.js --port 3000')).toEqual({
      file: 'node',
      args: ['server.js', '--port', '3000'],
      raw: 'node server.js --port 3000',
    });
  });

  it('preserves quoted arguments', () => {
    const parsed = parseCommand('node "my script.js" --name "hello world"');
    expect(parsed.file).toBe('node');
    expect(parsed.args).toEqual(['my script.js', '--name', 'hello world']);
  });

  it.each([
    'npm install && rm -rf /',
    'npm start; whoami',
    'cat file | grep secret',
    'echo $(curl evil)',
    'node app.js > out.log',
    '`reboot`',
    'node app.js\nrm -rf /',
  ])('rejects shell metacharacters: %s', (command) => {
    expect(() => parseCommand(command)).toThrow(ValidationError);
  });

  it('rejects empty commands and empty install/build values are ignored', () => {
    expect(() => parseCommand('   ')).toThrow(ValidationError);
    expect(() => assertValidCommand('', 'Install command')).not.toThrow();
    expect(() => assertValidCommand(null, 'Build command')).not.toThrow();
  });
});
