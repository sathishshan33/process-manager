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

/** Hard bounds for per-project resource limits. Enforced by the API and the UI. */
export const RESOURCE_LIMIT_BOUNDS = {
  /** Maximum number of CPU cores a single project may be granted. */
  maxCpuCores: 128,
  /** Smallest accepted CPU core count. */
  minCpuCores: 0.1,
  /** Smallest accepted memory limit. */
  minMemoryBytes: 16 * 1024 * 1024,
  /** Largest accepted memory limit (1 TiB). */
  maxMemoryBytes: 1024 * 1024 * 1024 * 1024,
} as const;

/**
 * Configured hard limits for one project. `null` means "no limit".
 *
 * cgroup v2 can only express a single CPU quota, so `cpuCores` and
 * `cpuPerCorePercent` combine into one budget: 2 cores at 80% each is a 160%
 * total CPU quota (160000us per 100000us period).
 */
export interface ResourceLimits {
  cpuCores: number | null;
  cpuPerCorePercent: number | null;
  memoryMaxBytes: number | null;
}

/** Input accepted by the API for resource limits. */
export interface ResourceLimitInput {
  cpuCores?: number | null;
  cpuPerCorePercent?: number | null;
  memoryMaxBytes?: number | null;
}

/** Limits as actually applied to a running process, read back from the kernel. */
export interface AppliedResourceLimits {
  /** Total CPU budget in percent, where 100 is one full core. */
  cpuQuotaPercent: number | null;
  memoryMaxBytes: number | null;
}

export type ResourceControlMechanism = 'cgroup2' | 'none';

export interface ResourceControlStatus {
  available: boolean;
  mechanism: ResourceControlMechanism;
  reason: string | null;
  /** Absolute cgroup v2 path used for application limits, when available. */
  basePath: string | null;
}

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
  /** Configured limits; `null` when the project is unlimited. */
  resourceLimits: ResourceLimits | null;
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
  /** Limits the running process is actually subject to; `null` when unlimited or not enforced. */
  limits: AppliedResourceLimits | null;
}

export interface DiskUsage {
  device: string;
  label: string;
  model: string | null;
  mountpoint: string | null;
  filesystem: string | null;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  usagePercent: number;
  mounted: boolean;
  temperatureC: number | null;
}

export interface TemperatureReading {
  chip: string;
  label: string;
  celsius: number;
}

export interface CpuCoreUsage {
  index: number;
  usagePercent: number;
}

export interface CpuDetails {
  model: string;
  speedMhz: number;
  usagePercent: number;
  cores: CpuCoreUsage[];
  temperatures: TemperatureReading[];
}

export interface MemoryDetails {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  freeBytes: number;
  cachedBytes: number;
  buffersBytes: number;
  swapTotalBytes: number;
  swapUsedBytes: number;
  usagePercent: number;
  temperatures: TemperatureReading[];
}

export interface SystemHardware {
  hostname: string;
  os: string;
  kernel: string;
  arch: string;
  nodeVersion: string;
  systemVendor: string | null;
  systemModel: string | null;
  boardVendor: string | null;
  boardModel: string | null;
  biosVendor: string | null;
  biosVersion: string | null;
  biosDate: string | null;
}

export interface SystemDetails {
  sampledAt: string;
  localTime: string;
  timezone: string;
  uptimeSeconds: number;
  loadAverage: number[];
  cpu: CpuDetails;
  memory: MemoryDetails;
  disks: DiskUsage[];
  hardware: SystemHardware;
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
  disks: DiskUsage[];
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
  cpuPercent: number;
  memoryBytes: number;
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
  resourceLimits?: ResourceLimitInput | null;
}

export type ProjectUpdateInput = Partial<Omit<ProjectCreateInput, 'sourceType'>>;

export interface DatabaseDumpDto {
  id: string;
  fileName: string;
  downloadUrl: string;
}

export interface ManagerSettings {
  logRetentionDays: number;
  logMaxFileBytes: number;
  logMaxFiles: number;
  metricsRetentionHours: number;
  autoRestartEnabled: boolean;
  defaultStopTimeoutMs: number;
}

export type UptimeNetworkState = 'ok' | 'down' | 'unknown';

export interface UptimeCheckDto {
  id: number;
  checkedAt: string;
  network: UptimeNetworkState;
  responseTimeMs: number | null;
  error: string | null;
  intervalSeconds: number;
}

export interface UptimeSettingsDto {
  enabled: boolean;
  intervalSeconds: number;
  endpoint: string;
  timeoutMs: number;
}

export interface UptimeCurrentStatus {
  server: 'up' | 'unknown';
  network: UptimeNetworkState;
  schedulerActive: boolean;
  lastCheckAt: string | null;
  lastCheck: UptimeCheckDto | null;
  lastSuccessAt: string | null;
  nextCheckAt: string | null;
  totalChecks: number;
}

export interface UptimeStatusResponse {
  settings: UptimeSettingsDto;
  current: UptimeCurrentStatus;
}

export interface UptimeGapDto {
  start: string;
  end: string;
  durationMs: number;
  missingChecks: number;
}

export interface UptimeIncidentDto {
  start: string;
  end: string;
  durationMs: number;
  checks: number;
  error: string | null;
}

export interface UptimeIntervalSegmentDto {
  intervalSeconds: number;
  from: string;
  to: string;
  checks: number;
}

export interface UptimeStatsDto {
  period: {
    from: string;
    to: string;
  };
  counts: {
    recordedChecks: number;
    missingChecks: number;
    networkOk: number;
    networkDown: number;
    networkUnknown: number;
    networkFailures: number;
  };
  uptime: {
    serverUptimePercent: number | null;
    serverUpMs: number;
    serverUnknownMs: number;
    networkUptimePercent: number | null;
    networkDowntimePercent: number | null;
    longestContinuousServerMs: number;
  };
  network: {
    averageResponseTimeMs: number | null;
    minResponseTimeMs: number | null;
    maxResponseTimeMs: number | null;
    p95ResponseTimeMs: number | null;
    longestOutageMs: number;
    longestOutageChecks: number;
  };
  gaps: UptimeGapDto[];
  incidents: UptimeIncidentDto[];
  intervalSegments: UptimeIntervalSegmentDto[];
}

export interface UptimeTimelinePoint {
  timestamp: string;
  serverUptimePercent: number | null;
  networkUptimePercent: number | null;
  latencyMs: number | null;
  recordedChecks: number;
  missingChecks: number;
}

export interface UptimeTimelineResponse {
  from: string;
  to: string;
  bucketSeconds: number;
  points: UptimeTimelinePoint[];
}

export interface UptimeHistoryResponse {
  checks: UptimeCheckDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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

/** Total CPU budget in percent (100 = one full core). */
export function effectiveCpuQuotaPercent(
  limits: ResourceLimits | null | undefined,
): number | null {
  if (!limits || limits.cpuCores === null) return null;
  const perCore = limits.cpuPerCorePercent ?? 100;
  return Math.round(limits.cpuCores * perCore * 10) / 10;
}

/** CPU quota in microseconds per 100ms period, as written to cgroup `cpu.max`. */
export function effectiveCpuQuotaMicros(
  limits: ResourceLimits | null | undefined,
): number | null {
  const percent = effectiveCpuQuotaPercent(limits);
  // The kernel rejects cpu.max quotas below 1000us (1% of one core).
  return percent === null ? null : Math.max(1000, Math.round(percent * 1000));
}
