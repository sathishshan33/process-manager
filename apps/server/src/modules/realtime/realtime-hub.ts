import type { WebSocket } from 'ws';
import type {
  DaemonInfo,
  LogEntry,
  OverviewResponse,
  ProjectDto,
  WsServerMessage,
} from '@process-manager/shared';
import { events } from '../../lib/events.js';
import { logger } from '../../lib/logger.js';

interface ClientState {
  socket: WebSocket;
  subscriptions: Set<string>;
  alive: boolean;
}

export class RealtimeHub {
  private clients = new Map<WebSocket, ClientState>();
  private heartbeat: NodeJS.Timeout | null = null;

  constructor() {
    events.on('log', (entry) => this.broadcastLog(entry));
    events.on('deploymentChanged', (deployment) =>
      this.broadcast({ type: 'deployment', data: deployment }),
    );
    events.on('deploymentLog', (data) => {
      this.broadcast({ type: 'deployment_log', data }, { projectId: data.projectId });
    });
    events.on('notification', (data) => {
      this.broadcast({ type: 'notification', data });
    });
  }

  start(): void {
    this.heartbeat = setInterval(() => {
      for (const state of this.clients.values()) {
        if (!state.alive) {
          state.socket.terminate();
          this.clients.delete(state.socket);
          continue;
        }
        state.alive = false;
        try {
          state.socket.ping();
        } catch {
          state.socket.terminate();
          this.clients.delete(state.socket);
        }
      }
    }, 30_000);
    this.heartbeat.unref();
  }

  stop(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const state of this.clients.values()) {
      try {
        state.socket.close(1001, 'Server shutting down');
      } catch {
        state.socket.terminate();
      }
    }
    this.clients.clear();
  }

  add(socket: WebSocket): void {
    const state: ClientState = { socket, subscriptions: new Set(), alive: true };
    this.clients.set(socket, state);
    socket.on('pong', () => {
      state.alive = true;
    });
    socket.on('close', () => this.clients.delete(socket));
    socket.on('error', (error) => {
      logger.debug({ err: error }, 'websocket error');
    });
  }

  sendHello(socket: WebSocket, daemon: DaemonInfo): void {
    this.send(socket, { type: 'hello', data: daemon });
  }

  subscribe(socket: WebSocket, projectId: string): void {
    this.clients.get(socket)?.subscriptions.add(projectId);
  }

  unsubscribe(socket: WebSocket, projectId: string): void {
    this.clients.get(socket)?.subscriptions.delete(projectId);
  }

  broadcastOverview(overview: OverviewResponse): void {
    this.broadcast({ type: 'overview', data: overview });
  }

  broadcastProject(project: ProjectDto): void {
    this.broadcast({ type: 'project', data: project });
  }

  broadcastProjectRemoved(projectId: string): void {
    this.broadcast({ type: 'project_removed', data: { projectId } });
  }

  private broadcastLog(entry: LogEntry): void {
    for (const state of this.clients.values()) {
      if (state.subscriptions.has(entry.projectId)) {
        this.send(state.socket, { type: 'log', data: entry });
      }
    }
  }

  private broadcast(
    message: WsServerMessage,
    options: { projectId?: string; all?: boolean; skipRemoved?: boolean } = {},
  ): void {
    for (const state of this.clients.values()) {
      if (message.type === 'project_removed' && options.skipRemoved) {
        continue;
      }
      if (options.projectId && !state.subscriptions.has(options.projectId)) continue;
      this.send(state.socket, message);
    }
  }

  private send(socket: WebSocket, message: WsServerMessage): void {
    if (socket.readyState !== socket.OPEN) return;
    try {
      socket.send(JSON.stringify(message));
    } catch (error) {
      logger.debug({ err: error }, 'failed to send websocket message');
    }
  }
}
