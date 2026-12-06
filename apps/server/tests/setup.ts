import path from 'node:path';

// Stable, non-production values so unit tests can import modules that depend on
// config without a developer .env file. No database connection is made.
process.env.NODE_ENV ??= 'test';
process.env.SERVER_MANAGER_DATABASE_URL ??= 'mysql://test:test@127.0.0.1:3306/server_manager_test';
process.env.SERVER_MANAGER_ADMIN_USERNAME ??= 'admin';
process.env.SERVER_MANAGER_ADMIN_PASSWORD_HASH ??=
  '$2b$12$n2ZPdMkiRPuSUXrx.LpJqugRd3MV1m7nw5MFBMjcvTPZmAoEglJym';
process.env.SERVER_MANAGER_SESSION_SECRET ??= 'test-session-secret-with-at-least-32-characters';
process.env.SERVER_MANAGER_ENCRYPTION_KEY ??=
  'd06a19f6f5c107e04660a044844fc910b50114acabbde396259a33817425943f';
process.env.SERVER_MANAGER_PROJECTS_ROOT ??= path.join(process.cwd(), '.tmp', 'test-projects');
process.env.SERVER_MANAGER_DATA_DIR ??= path.join(process.cwd(), '.tmp', 'test-data');
process.env.SERVER_MANAGER_AUTO_MIGRATE ??= 'false';
process.env.SERVER_MANAGER_LOG_LEVEL ??= 'silent';
