import * as React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Cpu, MemoryStick, RotateCcw } from 'lucide-react';
import {
  effectiveCpuQuotaPercent,
  type MetricSample,
  type ProcessSessionDto,
  type ProjectDto,
} from '@server-manager/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProjectMetrics, useProjectSessions } from '@/hooks/use-queries';
import { cn, formatBytes, formatCpu, formatUptime, relativeTime } from '@/lib/utils';

const RANGES = [
  { label: '1h', hours: 1 },
  { label: '6h', hours: 6 },
  { label: '24h', hours: 24 },
  { label: '72h', hours: 72 },
];

interface ChartPoint {
  time: number;
  cpu: number;
  memory: number;
}

export function ProjectMonitoringTab({ project }: { project: ProjectDto }) {
  const [hours, setHours] = React.useState(6);
  const metrics = useProjectMetrics(project.id, hours);
  const sessions = useProjectSessions(project.id);

  const points: ChartPoint[] = (metrics.data?.samples ?? []).map((sample: MetricSample) => ({
    time: new Date(sample.timestamp).getTime(),
    cpu: sample.cpuPercent,
    memory: sample.memoryBytes,
  }));

  const restartSessions = (sessions.data ?? []).filter(
    (session) => session.startedAt !== project.runtime.startedAt,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-medium text-ink">Resource history</h2>
          <p className="mt-1 text-[11px] text-subtle">
            Samples are collected from the process tree and retained in MySQL.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-line bg-panel/60 p-0.5">
          {RANGES.map((range) => (
            <button
              key={range.hours}
              type="button"
              onClick={() => setHours(range.hours)}
              className={cn(
                'rounded px-2.5 py-1 font-mono text-[10px] transition-colors',
                hours === range.hours
                  ? 'bg-elevated text-ink'
                  : 'text-subtle hover:text-muted',
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MiniMetric
          icon={Cpu}
          label="CPU now"
          value={formatCpu(project.runtime.cpuPercent)}
          hint={
            effectiveCpuQuotaPercent(project.resourceLimits) === null
              ? undefined
              : `${effectiveCpuQuotaPercent(project.resourceLimits)}% cap`
          }
        />
        <MiniMetric
          icon={MemoryStick}
          label="Memory now"
          value={formatBytes(project.runtime.memoryBytes)}
          hint={
            project.resourceLimits?.memoryMaxBytes != null
              ? `${formatBytes(project.resourceLimits.memoryMaxBytes)} cap`
              : undefined
          }
        />
        <MiniMetric icon={Activity} label="Processes" value={String(project.runtime.processCount)} />
      </div>

      {metrics.isPending ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-[270px]" />
          <Skeleton className="h-[270px]" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            title="CPU usage"
            current={formatCpu(project.runtime.cpuPercent)}
            data={points}
            dataKey="cpu"
            color="#ff5c8a"
            unit="%"
            formatValue={(value) => formatCpu(value)}
          />
          <ChartCard
            title="Memory usage"
            current={formatBytes(project.runtime.memoryBytes)}
            data={points}
            dataKey="memory"
            color="#5eead4"
            formatValue={(value) => formatBytes(value)}
          />
        </div>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-line/70 pb-3.5">
          <div>
            <CardTitle>Process &amp; restart history</CardTitle>
            <p className="mt-0.5 text-[10px] text-subtle">
              {project.runtime.restartCount} recorded restarts · current uptime{' '}
              {formatUptime(project.runtime.uptimeSeconds)}
            </p>
          </div>
          <RotateCcw className="h-3.5 w-3.5 text-subtle" />
        </CardHeader>
        {sessions.isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-10" />
            ))}
          </div>
        ) : sessions.data?.length ? (
          <>
            <div className="divide-y divide-line/50 md:hidden">
              {sessions.data.slice(0, 20).map((session: ProcessSessionDto) => (
                <div key={session.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-muted">PID {session.pid}</span>
                      <SessionStatus status={session.status} />
                    </div>
                    <span className="font-mono text-[9px] text-subtle">
                      {session.sessionUuid.slice(0, 8)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[9px] text-subtle">
                    <span>started {relativeTime(session.startedAt)}</span>
                    <span>stopped {session.stoppedAt ? relativeTime(session.stoppedAt) : '-'}</span>
                    <span>exit {session.exitSignal ?? session.exitCode ?? '-'}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr className="border-b border-line text-[9px] uppercase tracking-[0.07em] text-subtle">
                  <th className="px-4 py-2 font-medium">PID</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Started</th>
                  <th className="px-3 py-2 font-medium">Stopped</th>
                  <th className="px-3 py-2 font-medium">Exit</th>
                  <th className="px-4 py-2 font-medium">Session</th>
                </tr>
              </thead>
              <tbody>
                {sessions.data.slice(0, 20).map((session: ProcessSessionDto) => (
                  <tr key={session.id} className="border-b border-line/50 last:border-b-0">
                    <td className="px-4 py-2.5 font-mono text-[10px] text-muted">{session.pid}</td>
                    <td className="px-3 py-2.5">
                      <SessionStatus status={session.status} />
                    </td>
                    <td className="px-3 py-2.5 text-[10px] text-subtle">
                      {relativeTime(session.startedAt)}
                    </td>
                    <td className="px-3 py-2.5 text-[10px] text-subtle">
                      {session.stoppedAt ? relativeTime(session.stoppedAt) : '-'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-subtle">
                      {session.exitSignal ?? session.exitCode ?? '-'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[9px] text-subtle">
                      {session.sessionUuid.slice(0, 8)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        ) : (
          <div className="px-4 py-8 text-center text-[11px] text-subtle">
            No process sessions recorded yet.
          </div>
        )}
      </Card>
      {restartSessions.length === 0 && sessions.data?.length ? (
        <p className="text-[10px] text-subtle">Only the current process session is recorded.</p>
      ) : null}
    </div>
  );
}

function MiniMetric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Cpu;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-panel/60 px-3.5 py-3">
      <div className="grid h-7 w-7 place-items-center rounded border border-line bg-elevated">
        <Icon className="h-3.5 w-3.5 text-subtle" />
      </div>
      <div>
        <div className="text-[9px] uppercase tracking-[0.07em] text-subtle">{label}</div>
        <div className="mt-0.5 font-mono text-[12px] text-ink">
          {value}
          {hint ? <span className="ml-1.5 text-[9px] text-subtle">{hint}</span> : null}
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  current,
  data,
  dataKey,
  color,
  unit,
  formatValue,
}: {
  title: string;
  current: string;
  data: ChartPoint[];
  dataKey: 'cpu' | 'memory';
  color: string;
  unit?: string;
  formatValue: (value: number) => string;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-1">
        <CardTitle>{title}</CardTitle>
        <span className="font-mono text-[11px] text-ink">{current}</span>
      </CardHeader>
      <CardContent className="px-1 pb-2 pt-2">
        <div className="h-[210px] w-full">
          {data.length === 0 ? (
            <div className="grid h-full place-items-center text-center">
              <div>
                <Activity className="mx-auto mb-2 h-4 w-4 text-subtle/50" />
                <p className="text-[10.5px] text-subtle">No samples yet.</p>
              </div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 14, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id={`gradient-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#20232a" strokeDasharray="2 4" vertical={false} />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(value: number) =>
                    new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  }
                  stroke="#2b2f38"
                  tick={{ fill: '#747984', fontSize: 9, fontFamily: 'JetBrains Mono Variable' }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={34}
                />
                <YAxis
                  stroke="#2b2f38"
                  tick={{ fill: '#747984', fontSize: 9, fontFamily: 'JetBrains Mono Variable' }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  tickFormatter={(value: number) =>
                    dataKey === 'memory' ? formatBytes(value, 0) : `${Math.round(value)}${unit ?? ''}`
                  }
                />
                <Tooltip
                  contentStyle={{
                    background: '#111419',
                    border: '1px solid #2b2f38',
                    borderRadius: 8,
                    fontSize: 10,
                    fontFamily: 'JetBrains Mono Variable',
                    color: '#f2f3f5',
                    boxShadow: '0 20px 50px -20px rgba(0,0,0,.8)',
                  }}
                  labelFormatter={(value) => new Date(Number(value)).toLocaleString()}
                  formatter={(value) => [formatValue(Number(value)), title]}
                />
                <Area
                  type="monotone"
                  dataKey={dataKey}
                  stroke={color}
                  strokeWidth={1.4}
                  fill={`url(#gradient-${dataKey})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function SessionStatus({ status }: { status: ProcessSessionDto['status'] }) {
  const map: Record<string, string> = {
    running: 'border-success/25 bg-success/[0.07] text-success',
    starting: 'border-warning/25 bg-warning/[0.07] text-warning',
    stopping: 'border-warning/25 bg-warning/[0.07] text-warning',
    stopped: 'border-line-strong bg-white/[0.03] text-subtle',
    crashed: 'border-danger/25 bg-danger/[0.07] text-danger',
    lost: 'border-danger/25 bg-danger/[0.07] text-danger',
  };
  return (
    <span className={cn('rounded-[4px] border px-1.5 py-0.5 text-[9px] capitalize', map[status])}>
      {status}
    </span>
  );
}
