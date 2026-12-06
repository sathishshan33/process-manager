import {
  Activity,
  Clock3,
  Cpu,
  FolderOpen,
  Gauge,
  GitBranch,
  GitCommitHorizontal,
  MemoryStick,
  Network,
  ServerCog,
  Terminal,
} from 'lucide-react';
import { effectiveCpuQuotaPercent, type ProjectDto } from '@server-manager/shared';
import { ProjectActions } from '@/components/projects/project-actions';
import { DeploymentStatusBadge } from '@/components/deployments/deployment-status';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useProjectDeployments, useResourceControl } from '@/hooks/use-queries';
import {
  compactHash,
  formatBytes,
  formatCpu,
  formatUptime,
  relativeTime,
  repositoryLabel,
} from '@/lib/utils';

export function ProjectOverviewTab({
  project,
  onTabChange,
}: {
  project: ProjectDto;
  onTabChange: (tab: string) => void;
}) {
  const deployments = useProjectDeployments(project.id);
  const resourceControl = useResourceControl();
  const runtime = project.runtime;
  const limits = project.resourceLimits;
  const applied = runtime.limits;
  const cpuQuota = effectiveCpuQuotaPercent(limits);
  const limitsPending =
    runtime.status === 'running' &&
    ((cpuQuota ?? null) !== (applied?.cpuQuotaPercent ?? null) ||
      (limits?.memoryMaxBytes ?? null) !== (applied?.memoryMaxBytes ?? null));

  const cards = [
    {
      label: 'Status',
      value: runtime.status.charAt(0).toUpperCase() + runtime.status.slice(1),
      icon: Activity,
      sub: runtime.autoRestartScheduled ? 'restart scheduled' : runtime.lastExitSignal ?? 'process state',
    },
    { label: 'PID', value: runtime.pid ?? '-', icon: ServerCog, sub: runtime.sessionId ? 'managed child' : 'no process' },
    {
      label: 'CPU',
      value: formatCpu(runtime.cpuPercent),
      icon: Cpu,
      sub: cpuQuota === null ? `${runtime.processCount} processes` : `of ${cpuQuota}% cap`,
    },
    {
      label: 'Memory',
      value: formatBytes(runtime.memoryBytes),
      icon: MemoryStick,
      sub:
        limits?.memoryMaxBytes != null
          ? `of ${formatBytes(limits.memoryMaxBytes)} cap`
          : 'resident set size',
    },
    { label: 'Uptime', value: formatUptime(runtime.uptimeSeconds), icon: Clock3, sub: `${runtime.restartCount} restarts` },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border border-line bg-panel/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] uppercase tracking-[0.07em] text-subtle">{card.label}</span>
              <card.icon className="h-3.5 w-3.5 text-subtle/60" strokeWidth={1.7} />
            </div>
            <div className="stat-value mt-2.5 truncate font-mono text-[19px] font-medium leading-none text-ink">
              {card.value}
            </div>
            <div className="mt-1.5 truncate text-[9.5px] text-subtle">{card.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-line/70 pb-3.5">
            <CardTitle>Runtime</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onTabChange('configuration')}>
              <Terminal className="h-3.5 w-3.5" />
              Edit commands
            </Button>
          </CardHeader>
          <CardContent className="space-y-0 p-0">
            {project.sourceType === 'git' ? (
              <>
                <DetailRow icon={GitBranch} label="Repository" value={repositoryLabel(project.repositoryUrl)} mono />
                <DetailRow icon={GitCommitHorizontal} label="Branch / commit" value={`${project.branch} · ${compactHash(project.lastCommitHash)}`} mono />
                <DetailRow icon={GitCommitHorizontal} label="Last commit" value={project.lastCommitMessage ?? 'Not deployed yet'} />
              </>
            ) : (
              <>
                <DetailRow icon={FolderOpen} label="Source" value="Local folder (no clone or pull)" />
                {project.lastCommitHash ? (
                  <DetailRow icon={GitCommitHorizontal} label="Git snapshot" value={`${compactHash(project.lastCommitHash)} · ${project.lastCommitMessage ?? ''}`} mono />
                ) : null}
              </>
            )}
            <DetailRow icon={Network} label="Working directory" value={project.installDirectory} mono />
            <DetailRow label="Runtime" value={project.runtimeType} mono />
            <DetailRow label="Port" value={project.port ? String(project.port) : 'Not configured'} mono />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <CardTitle>Process supervision</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
              <InfoPair label="Started" value={runtime.startedAt ? new Date(runtime.startedAt).toLocaleString() : '-'} />
              <InfoPair label="Session" value={runtime.sessionId ? runtime.sessionId.slice(0, 8) : '-'} mono />
              <InfoPair label="Restart policy" value={project.restartPolicy.replace('-', ' ')} />
              <InfoPair label="Restart limit" value={String(project.maxRestarts)} />
              <InfoPair label="Last exit code" value={runtime.lastExitCode === null ? '-' : String(runtime.lastExitCode)} mono />
              <InfoPair label="Last signal" value={runtime.lastExitSignal ?? '-'} mono />
              <div className="sm:col-span-2">
                <div className="mb-1.5 text-[9px] uppercase tracking-[0.07em] text-subtle">Start command</div>
                <code className="block overflow-x-auto rounded border border-line bg-[#080a0c] px-2.5 py-2 font-mono text-[10.5px] text-muted">
                  {project.startCommand}
                </code>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-line/70 pb-3.5">
              <CardTitle>Resource limits</CardTitle>
              {limits ? (
                <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.05em] text-subtle">
                  {applied ? 'enforced' : 'not enforced'}
                </span>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3 p-4">
              {limits ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoPair
                      label="CPU budget"
                      value={cpuQuota === null ? 'Unlimited' : `${cpuQuota}%`}
                    />
                    <InfoPair
                      label="Memory cap"
                      value={
                        limits.memoryMaxBytes == null
                          ? 'Unlimited'
                          : formatBytes(limits.memoryMaxBytes)
                      }
                    />
                    <InfoPair
                      label="Cores × ceiling"
                      value={
                        cpuQuota === null
                          ? '-'
                          : `${limits.cpuCores} × ${limits.cpuPerCorePercent ?? 100}%`
                      }
                    />
                    <InfoPair
                      label="Applied to process"
                      value={
                        applied
                          ? `${applied.cpuQuotaPercent ?? '—'}% CPU${
                              applied.memoryMaxBytes
                                ? ` · ${formatBytes(applied.memoryMaxBytes)}`
                                : ''
                            }`
                          : 'Not enforced'
                      }
                    />
                  </div>
                  {limitsPending ? (
                    <p className="rounded border border-warning/25 bg-warning/[0.05] px-2.5 py-1.5 text-[10px] text-warning">
                      Saved limits differ from the running process. Restart or deploy to apply them.
                    </p>
                  ) : null}
                  {resourceControl.data?.available === false ? (
                    <p className="flex items-start gap-1.5 text-[10px] leading-4 text-warning/90">
                      <Gauge className="mt-0.5 h-3 w-3 shrink-0" />
                      Not enforced: {resourceControl.data.reason}.
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] text-subtle">No CPU or memory limit configured.</p>
                    <Button variant="outline" size="sm" onClick={() => onTabChange('configuration')}>
                      Set limits
                    </Button>
                  </div>
                  {limitsPending ? (
                    <p className="rounded border border-warning/25 bg-warning/[0.05] px-2.5 py-1.5 text-[10px] text-warning">
                      The running process still has the previous cgroup limit. Restart or deploy to
                      remove it.
                    </p>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel/50 px-3.5 py-3">
            <ProjectActions project={project} variant="buttons" onLogs={() => onTabChange('logs')} onSettings={() => onTabChange('configuration')} />
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-line/70 pb-3.5">
          <div>
            <CardTitle>Recent deployments</CardTitle>
            <p className="mt-0.5 text-[10px] text-subtle">
              Last deployed {project.lastDeployedAt ? relativeTime(project.lastDeployedAt) : 'never'}.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => onTabChange('deployments')}>
            View all
          </Button>
        </CardHeader>
        <div className="divide-y divide-line/50">
          {deployments.data?.length ? (
            deployments.data.slice(0, 4).map((deployment) => (
              <div key={deployment.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-subtle" />
                <span className="font-mono text-[10px] text-muted">{compactHash(deployment.commitHash)}</span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                  {deployment.commitMessage ?? 'No commit message'}
                </span>
                <DeploymentStatusBadge status={deployment.status} />
                <span className="font-mono text-[9px] text-subtle">{relativeTime(deployment.startedAt)}</span>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-center text-[11px] text-subtle">
              No deployments yet. Deploy from the actions above.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon?: typeof GitBranch;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-line/50 px-4 py-2.5 last:border-b-0">
      {Icon ? <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-subtle/60" /> : <span className="w-3.5 shrink-0" />}
      <span className="w-[130px] shrink-0 text-[10px] text-subtle">{label}</span>
      <span
        className={`min-w-0 flex-1 break-all text-[11px] text-muted ${mono ? 'font-mono text-[10px]' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}

function InfoPair({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-[0.07em] text-subtle">{label}</div>
      <div className={`mt-1 truncate text-[11px] text-muted ${mono ? 'font-mono text-[10px]' : ''}`}>
        {value}
      </div>
    </div>
  );
}
