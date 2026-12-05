/**
 * Shared API contracts. These types are consumed by both the Fastify server and
 * the React client so that the wire format cannot silently drift.
 */

export const RUNTIME_TYPES = ['node', 'python', 'bun', 'other'] as const;
export type RuntimeType = (typeof RUNTIME_TYPES)[number];

export const PROJECT_SOURCE_TYPES = ['git', 'local'] as const;
export type ProjectSourceType = (typeof PROJECT_SOURCE_TYPES)[number];

export const PROJECT_STATUSES = [
  'running',
  'stopped',
  'starting',
  'stopping',
  'crashed',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const DESIRED_STATES = ['running', 'stopped'] as const;
export type DesiredState = (typeof DESIRED_STATES)[number];

export const RESTART_POLICIES = ['always', 'on-failure', 'never'] as const;
export type RestartPolicy = (typeof RESTART_POLICIES)[number];

export const DEPLOYMENT_STATUSES = [
  'queued',
  'running',
  'success',
  'failed',
  'cancelled',
] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

export const PROCESS_STATUSES = [
  'starting',
  'running',
  'stopping',
  'stopped',
  'crashed',
  'lost',
] as const;
export type ProcessStatus = (typeof PROCESS_STATUSES)[number];

export const LOG_TYPES = ['stdout', 'stderr', 'system'] as const;
export type LogType = (typeof LOG_TYPES)[number];

export interface ProjectDto {
  id: string;
  name: string;
  slug: string;
  sourceType: ProjectSourceType;
  repositoryUrl: string;
  branch: string;
  installDirectory: string;
  runtimeType: RuntimeType;
  installCommand: string | null;
  buildCommand: string | null;
  startCommand: string;
  /** Secret values are always returned masked by the API. */
  environmentVariables: Record<string, string>;
  port: number | null;
  desiredState: DesiredState;
  restartPolicy: RestartPolicy;
  maxRestarts: number;
  restartDelayMs: number;
  stopTimeoutMs: number;
  installOnDeploy: boolean;
  lastCommitHash: string | null;
  lastCommitMessage: string | null;
  lastDeployedAt: string | null;
  createdAt: string;
  updatedAt: string;
  runtime: ProjectRuntime;
}

export interface ProjectRuntime {
  status: ProjectStatus;
  pid: number | null;
  sessionId: string | null;
  startedAt: string | null;
  uptimeSeconds: number | null;
  cpuPercent: number;
  memoryBytes: number;
  processCount: number;
  restartCount: number;
  lastExitCode: number | null;
  lastExitSignal: string | null;
  autoRestartScheduled: boolean;
}

export interface SystemMetrics {
  cpuUsagePercent: number;
  cpuCores: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  memoryPercent: number;
  loadAverage: number[];
  uptimeSeconds: number;
  platform: string;
  arch: string;
  nodeVersion: string;
}

export interface DaemonInfo {
  status: 'online';
  pid: number;
  version: string;
  startedAt: string;
  uptimeSeconds: number;
  shutdownMode: 'preserve' | 'stop';
  host: string;
  port: number;
}

export interface OverviewStats {
  totalProjects: number;
  runningProjects: number;
  stoppedProjects: number;
  crashedProjects: number;
  totalCpuPercent: number;
  totalMemoryBytes: number;
  memoryPercent: number;
  systemUptimeSeconds: number;
  daemonUptimeSeconds: number;
}

export interface OverviewResponse {
  stats: OverviewStats;
  system: SystemMetrics;
  daemon: DaemonInfo;
  projects: ProjectDto[];
  recentDeployments: DeploymentDto[];
}

export interface DeploymentDto {
  id: string;
  projectId: string;
  projectName?: string;
  commitHash: string | null;
  commitMessage: string | null;
  branch: string;
  status: DeploymentStatus;
  trigger: 'manual' | 'auto' | 'rollback';
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  logs?: string;
}

export interface ProcessSessionDto {
  id: string;
  projectId: string;
  pid: number;
  sessionUuid: string;
  command: string;
  status: ProcessStatus;
  startedAt: string;
  stoppedAt: string | null;
  exitCode: number | null;
  exitSignal: string | null;
  processStartTime: string;
}

export interface LogEntry {
  id?: number;
  projectId: string;
  sessionId: string | null;
  type: LogType;
  message: string;
  timestamp: string;
}

export interface LogsResponse {
  logs: LogEntry[];
  nextCursor: string | null;
}

export interface MetricSample {
  timestamp: string;
  cpuPercent: number;
  memoryBytes: number;
  processCount: number;
}

export interface ProjectMetricsResponse {
  current: ProjectRuntime;
  samples: MetricSample[];
}

export interface GitStatus {
  isRepo: boolean;
  branch: string | null;
  commitHash: string | null;
  commitMessage: string | null;
  ahead: number;
  behind: number;
  dirty: boolean;
  files: string[];
  error?: string;
}

export interface GitBranch {
  name: string;
  current: boolean;
  remote: boolean;
}

export interface DeployRequest {
  /** Deploy a specific historical commit instead of the configured branch tip. */
  commitHash?: string;
  /** Overwrite local changes. Requires an explicit user choice in the UI. */
  force?: boolean;
  /** Override the project's install-on-deploy setting for one run. */
  installDependencies?: boolean;
}

export interface ProjectCreateInput {
  name: string;
  sourceType?: ProjectSourceType;
  /** Required when sourceType is "git". Ignored for local folders. */
  repositoryUrl?: string;
  /** Required when sourceType is "git". Ignored for local folders. */
  branch?: string;
  installDirectory: string;
  runtimeType: RuntimeType;
  installCommand?: string | null;
  buildCommand?: string | null;
  startCommand: string;
  environmentVariables?: Record<string, string>;
  port?: number | null;
  restartPolicy?: RestartPolicy;
  maxRestarts?: number;
  restartDelayMs?: number;
  stopTimeoutMs?: number;
  installOnDeploy?: boolean;
}

export type ProjectUpdateInput = Partial<Omit<ProjectCreateInput, 'sourceType'>>;

export interface ManagerSettings {
  logRetentionDays: number;
  logMaxFileBytes: number;
  logMaxFiles: number;
  metricsRetentionHours: number;
  autoRestartEnabled: boolean;
  defaultStopTimeoutMs: number;
}

export type WsClientMessage =
  | { type: 'subscribe_logs'; projectId: string }
  | { type: 'unsubscribe_logs'; projectId: string }
  | { type: 'ping' };

export type WsServerMessage =
  | { type: 'hello'; data: DaemonInfo }
  | { type: 'overview'; data: OverviewResponse }
  | { type: 'project'; data: ProjectDto }
  | { type: 'project_removed'; data: { projectId: string } }
  | { type: 'log'; data: LogEntry }
  | { type: 'deployment'; data: DeploymentDto }
  | {
      type: 'deployment_log';
      data: {
        projectId: string;
        deploymentId: string;
        stream: 'stdout' | 'stderr' | 'system';
        message: string;
        timestamp: string;
      };
    }
  | { type: 'notification'; data: { level: 'info' | 'warn' | 'error'; message: string } }
  | { type: 'pong' };

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
