/**
 * Applications receive an allowlisted subset of the daemon environment plus
 * their configured variables. This prevents accidental inheritance of the
 * manager's database URL, session secret and encryption key.
 */
const PASS_THROUGH = new Set([
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'TERM',
  'LANG',
  'LANGUAGE',
  'LC_ALL',
  'LC_CTYPE',
  'TZ',
  'TMPDIR',
  'TEMP',
  'TMP',
  'SSH_AUTH_SOCK',
  'XDG_RUNTIME_DIR',
  'XDG_DATA_HOME',
  'XDG_CACHE_HOME',
  'NODE_EXTRA_CA_CERTS',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'no_proxy',
  'ALL_PROXY',
  'all_proxy',
  'npm_config_registry',
  'npm_config_cache',
  'GIT_SSH_COMMAND',
  'GIT_SSL_CAINFO',
  'GIT_TERMINAL_PROMPT',
]);

export function safeChildEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && PASS_THROUGH.has(key)) env[key] = value;
  }
  env.PROCESS_MANAGER_MANAGED = '1';
  env.PROCESS_MANAGER_VERSION = '0.1.0';
  for (const [key, value] of Object.entries(extra)) env[key] = value;
  return env;
}
