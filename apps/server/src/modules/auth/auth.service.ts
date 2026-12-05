import bcrypt from 'bcryptjs';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../../config.js';
import { hashToken, newSessionToken } from '../../lib/crypto.js';
import { UnauthorizedError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import type { AuthenticatedUser } from '../../types/internal.js';
import {
  createAuthSession,
  deleteAuthSession,
  deleteExpiredAuthSessions,
  findAuthSession,
  touchAuthSession,
} from './auth.repository.js';

export const SESSION_COOKIE = 'process-manager_session';
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export class AuthService {
  private cleanupTimer: NodeJS.Timeout | null = null;

  async authenticate(username: string, password: string): Promise<string> {
    const usernameMatches = username === config.adminUsername;
    // Always run a bcrypt comparison so a wrong username and a wrong password
    // take a comparable amount of time.
    const validPassword = await bcrypt.compare(password, config.adminPasswordHash);
    if (!usernameMatches || !validPassword) {
      throw new UnauthorizedError('Invalid username or password');
    }
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + config.sessionTtlHours * 60 * 60 * 1000);
    await createAuthSession({
      tokenHash: hashToken(token),
      username: config.adminUsername,
      expiresAt,
    });
    return token;
  }

  setSessionCookie(reply: FastifyReply, token: string): void {
    reply.setCookie(SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
      secure: config.cookieSecure,
      signed: true,
      maxAge: config.sessionTtlHours * 60 * 60,
    });
  }

  clearSessionCookie(reply: FastifyReply): void {
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  async resolveRequest(request: FastifyRequest): Promise<AuthenticatedUser | null> {
    const raw = request.cookies[SESSION_COOKIE];
    if (!raw) return null;
    const unsigned = request.unsignCookie(raw);
    if (!unsigned.valid || !unsigned.value) return null;
    const tokenHash = hashToken(unsigned.value);
    const session = await findAuthSession(tokenHash);
    if (!session) return null;
    if (session.expiresAt.getTime() <= Date.now()) {
      await deleteAuthSession(tokenHash);
      return null;
    }
    if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await touchAuthSession(tokenHash).catch((error: unknown) =>
        logger.debug({ err: error }, 'failed to touch auth session'),
      );
    }
    return { username: session.username, sessionId: session.id };
  }

  async logout(request: FastifyRequest): Promise<void> {
    const raw = request.cookies[SESSION_COOKIE];
    if (!raw) return;
    const unsigned = request.unsignCookie(raw);
    if (unsigned.valid && unsigned.value) {
      await deleteAuthSession(hashToken(unsigned.value));
    }
  }

  startCleanup(): void {
    this.cleanupTimer = setInterval(
      () => {
        void deleteExpiredAuthSessions().catch((error: unknown) =>
          logger.warn({ err: error }, 'failed to clean up expired auth sessions'),
        );
      },
      60 * 60 * 1000,
    );
    this.cleanupTimer.unref();
  }

  stopCleanup(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  async requireUser(request: FastifyRequest): Promise<AuthenticatedUser> {
    const user = await this.resolveRequest(request);
    if (!user) throw new UnauthorizedError();
    return user;
  }
}

export async function requireAuth(request: FastifyRequest): Promise<void> {
  const auth = request.server.authService;
  request.user = await auth.requireUser(request);
}
