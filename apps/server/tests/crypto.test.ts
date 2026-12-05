import { describe, expect, it } from 'vitest';
import {
  decryptJson,
  encryptJson,
  mergeMaskedEnvironment,
  redactSecrets,
  validateEnvironmentVariables,
} from '../src/lib/crypto.js';
import { ValidationError } from '../src/lib/errors.js';

describe('environment secret handling', () => {
  it('round-trips encrypted variables', () => {
    const environment = { API_KEY: 'super-secret-value', PORT: '3000' };
    const encrypted = encryptJson(environment);
    expect(encrypted).not.toContain('super-secret-value');
    expect(decryptJson(encrypted)).toEqual(environment);
  });

  it('rejects reserved Process-manager variables and invalid keys', () => {
    expect(() => validateEnvironmentVariables({ PROCESS_MANAGER_SESSION_ID: 'nope' })).toThrow(
      ValidationError,
    );
    expect(() => validateEnvironmentVariables({ 'bad key': 'value' })).toThrow(ValidationError);
    expect(() => validateEnvironmentVariables({ '1KEY': 'value' })).toThrow(ValidationError);
  });

  it('preserves masked values on update', () => {
    const merged = mergeMaskedEnvironment(
      { EXISTING: 'original-secret' },
      { EXISTING: '••••••••', NEW_KEY: 'new-value' },
    );
    expect(merged).toEqual({ EXISTING: 'original-secret', NEW_KEY: 'new-value' });
  });

  it('redacts configured secrets from captured text', () => {
    const output = redactSecrets('token=secret-value and api=abcd1234', [
      'secret-value',
      'abcd1234',
    ]);
    expect(output).toBe('token=[redacted] and api=[redacted]');
  });

  it('fails decryption with a tampered ciphertext', () => {
    const encrypted = encryptJson({ KEY: 'value' });
    const tampered = `${encrypted.slice(0, -2)}AA`;
    expect(() => decryptJson(tampered)).toThrow();
  });
});
