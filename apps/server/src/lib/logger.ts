import pino from 'pino';
import { config } from '../config.js';

export const logger = pino({
  name: 'server-manager',
  level: config.logLevel,
  base: { service: 'server-manager' },
  redact: {
    paths: [
      'password',
      'token',
      '*.password',
      '*.token',
      'req.headers.cookie',
      'req.headers.authorization',
      'environmentVariables',
      'env',
    ],
    censor: '[redacted]',
  },
  formatters: {
    level(label) {
      return { level: label };
    },
  },
});
