import type { DeploymentDto, DeploymentStatus } from '@process-manager/shared';
import type { DeploymentRow } from '../db/schema.js';

export function iso(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toDeploymentDto(
  row: DeploymentRow,
  projectName?: string | null,
  includeLogs = false,
): DeploymentDto {
  const completed = row.completedAt;
  return {
    id: row.id,
    projectId: row.projectId,
    ...(projectName ? { projectName } : {}),
    commitHash: row.commitHash,
    commitMessage: row.commitMessage,
    branch: row.branch,
    status: row.status as DeploymentStatus,
    trigger: row.trigger,
    error: row.error,
    startedAt: row.startedAt.toISOString(),
    completedAt: completed ? completed.toISOString() : null,
    durationMs: completed ? completed.getTime() - row.startedAt.getTime() : null,
    ...(includeLogs ? { logs: row.deploymentLogs ?? '' } : {}),
  };
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '-';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86_400)}d ${Math.floor((seconds % 86_400) / 3600)}h`;
}
