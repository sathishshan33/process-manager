import { EventEmitter } from 'node:events';
import type { DeploymentDto, DeploymentStatus, LogEntry, ProjectRuntime } from '@process-manager/shared';

export interface DeploymentLogEvent {
  projectId: string;
  deploymentId: string;
  stream: 'stdout' | 'stderr' | 'system';
  message: string;
  timestamp: string;
}

export interface NotificationEvent {
  level: 'info' | 'warn' | 'error';
  message: string;
}

interface ProcessManagerEvents {
  runtime: [projectId: string, runtime: ProjectRuntime];
  log: [entry: LogEntry];
  deploymentLog: [event: DeploymentLogEvent];
  deploymentChanged: [deployment: DeploymentDto];
  deploymentStatus: [deploymentId: string, status: DeploymentStatus];
  notification: [event: NotificationEvent];
  projectChanged: [projectId: string];
  projectRemoved: [projectId: string];
}

type Handler<K extends keyof ProcessManagerEvents> = (...args: ProcessManagerEvents[K]) => void;

class TypedEventBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(50);
  }

  on<K extends keyof ProcessManagerEvents>(event: K, handler: Handler<K>): this {
    this.emitter.on(event, handler);
    return this;
  }

  off<K extends keyof ProcessManagerEvents>(event: K, handler: Handler<K>): this {
    this.emitter.off(event, handler);
    return this;
  }

  emit<K extends keyof ProcessManagerEvents>(event: K, ...args: ProcessManagerEvents[K]): boolean {
    return this.emitter.emit(event, ...args);
  }

  removeAllListeners(): void {
    this.emitter.removeAllListeners();
  }
}

export const events = new TypedEventBus();
