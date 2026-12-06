import * as React from 'react';
import {
  Activity,
  CircuitBoard,
  Clock3,
  Cpu,
  Gauge,
  HardDrive,
  Layers,
  MemoryStick,
  RefreshCw,
  Server,
  Thermometer,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DiskUsage, TemperatureReading } from '@server-manager/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useSystemDetails } from '@/hooks/use-system-details';
import { cn, formatBytes, formatUptime } from '@/lib/utils';

function percent(value: number): string {
  return `${Math.min(100, Math.max(0, value)).toFixed(value < 10 ? 1 : 0)}%`;
}

function temperatureTone(value: number): string {
  if (value >= 85) return 'text-danger';
  if (value >= 70) return 'text-warning';
  return 'text-success';
}

function tempText(value: number | null): string {
  return value === null ? '-' : `${value.toFixed(1)} C`;
}

function Panel({
  icon: Icon,
  title,
  description,
  right,
  children,
  className,
}: {
  icon: typeof Cpu;
  title: string;
  description?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('overflow-hidden rounded-lg border border-line bg-panel/50', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[5px] border border-line bg-white/[0.02]">
            <Icon className="h-3.5 w-3.5 text-subtle" />
          </div>
          <div>
            <div className="text-[12px] font-medium text-ink">{title}</div>
            {description ? <div className="mt-0.5 text-[10px] text-subtle">{description}</div> : null}
          </div>
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

function TemperatureList({ readings }: { readings: TemperatureReading[] }) {
  if (readings.length === 0) {
    return <span className="text-[10px] text-subtle">No sensor exposed by Linux.</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {readings.map((reading) => (
        <span
          key={`${reading.chip}-${reading.label}`}
          className="inline-flex items-center gap-1.5 rounded-[4px] border border-line bg-white/[0.02] px-2 py-1 font-mono text-[9px]"
          title={reading.chip}
        >
          <span className="max-w-[150px] truncate text-subtle">{reading.label}</span>
          <span className={temperatureTone(reading.celsius)}>{reading.celsius.toFixed(1)} C</span>
        </span>
      ))}
    </div>
  );
}

function CoreBar({ index, usage }: { index: number; usage: number }) {
  const value = Math.min(100, Math.max(0, usage));
  return (
    <div className="rounded-[4px] border border-line/70 bg-white/[0.015] px-2 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[8.5px] text-subtle">C{index}</span>
        <span
          className={cn(
            'font-mono text-[9px]',
            value >= 85 ? 'text-danger' : value >= 65 ? 'text-warning' : 'text-muted',
          )}
        >
          {percent(value)}
        </span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.05]">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            value >= 85 ? 'bg-danger' : value >= 65 ? 'bg-warning' : 'bg-accent',
          )}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

function DiskUsageRow({ disk }: { disk: DiskUsage }) {
  const value = Math.min(100, Math.max(0, disk.usagePercent));
  return (
    <div className="px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <HardDrive className="h-3.5 w-3.5 shrink-0 text-subtle" />
            <span className="truncate text-[11.5px] font-medium text-muted">
              {disk.model ?? disk.label}
            </span>
            {disk.mounted ? (
              <span className="rounded-[3px] border border-success/20 bg-success/[0.05] px-1.5 py-0.5 font-mono text-[8px] text-success">
                mounted
              </span>
            ) : (
              <span className="rounded-[3px] border border-line px-1.5 py-0.5 font-mono text-[8px] text-subtle">
                unmounted
              </span>
            )}
          </div>
          <div className="mt-1 truncate font-mono text-[9px] text-subtle">
            {disk.device} · {disk.mountpoint ?? 'no mount'} · {disk.filesystem ?? 'unknown fs'}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 text-right">
          <div>
            <div className="font-mono text-[10px] text-muted">
              {disk.mounted
                ? `${formatBytes(disk.usedBytes)} / ${formatBytes(disk.totalBytes)}`
                : formatBytes(disk.totalBytes)}
            </div>
            <div className="mt-0.5 font-mono text-[8.5px] text-subtle">
              {disk.mounted ? `${disk.usagePercent.toFixed(1)}% used` : 'not in use'}
            </div>
          </div>
          <div className="min-w-[62px]">
            <div className="font-mono text-[8.5px] text-subtle">temp</div>
            <div
              className={cn(
                'mt-0.5 font-mono text-[10px]',
                disk.temperatureC === null
                  ? 'text-subtle'
                  : temperatureTone(disk.temperatureC),
              )}
            >
              {tempText(disk.temperatureC)}
            </div>
          </div>
        </div>
      </div>
      {disk.mounted ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-500',
              value >= 90 ? 'bg-danger' : value >= 75 ? 'bg-warning' : 'bg-accent',
            )}
            style={{ width: `${value}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function HardwareLine({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/40 py-2 last:border-0">
      <span className="shrink-0 font-mono text-[8.5px] uppercase tracking-[0.06em] text-subtle">
        {label}
      </span>
      <span className="min-w-0 break-words text-right font-mono text-[10px] text-muted">
        {value || 'Unknown'}
      </span>
    </div>
  );
}

export function SystemMonitorPage() {
  const system = useSystemDetails();
  const [clock, setClock] = React.useState(new Date());
  const [cpuHistory, setCpuHistory] = React.useState<{ time: number; cpu: number }[]>([]);

  React.useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    if (!system.data) return;
    setCpuHistory((history) =>
      [...history, { time: Date.now(), cpu: system.data.cpu.usagePercent }].slice(-45),
    );
  }, [system.data?.sampledAt]);

  const data = system.data;
  const timeZone = data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localTime = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(clock);
  const localDate = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(clock);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Hardware"
        title="System Monitor"
        description="Live CPU cores, memory, thermal sensors, disks, local time, and hardware identity."
        actions={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-line px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">
              <span className="h-1 w-1 rounded-full bg-success animate-pulse-soft" />
              2s live
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void system.refetch()}
              aria-label="Refresh system details"
              title="Refresh system details"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', system.isFetching && 'animate-spin')} />
            </Button>
          </>
        }
      />

      {system.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-[150px]" />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
            <Skeleton className="h-[460px]" />
            <Skeleton className="h-[460px]" />
          </div>
          <Skeleton className="h-[260px]" />
        </div>
      ) : system.isError || !data ? (
        <div className="rounded-lg border border-danger/25 bg-danger/[0.04]">
          <EmptyState
            icon={Gauge}
            title="Could not read system details"
            description={system.error instanceof Error ? system.error.message : 'Unknown error'}
          />
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-line bg-panel/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-subtle">
                  Local time
                </div>
                <div className="mt-1 font-mono text-[30px] font-medium leading-none tracking-[-0.04em] text-ink">
                  {localTime}
                </div>
                <div className="mt-1.5 text-[10px] text-subtle">
                  {localDate} · {timeZone}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
                <SummaryValue label="Host" value={data.hardware.hostname} />
                <SummaryValue label="OS" value={data.hardware.os} />
                <SummaryValue label="Kernel" value={data.hardware.kernel} />
                <SummaryValue label="Uptime" value={formatUptime(data.uptimeSeconds)} />
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
            <Panel
              icon={Cpu}
              title="CPU"
              description={data.cpu.model || 'Processor'}
              right={
                <div className="text-right">
                  <div className="font-mono text-[24px] font-medium leading-none text-accent">
                    {percent(data.cpu.usagePercent)}
                  </div>
                  <div className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.07em] text-subtle">
                    {data.cpu.cores.length} cores · {data.cpu.speedMhz} MHz
                  </div>
                </div>
              }
            >
              <div className="px-2 pt-3">
                {cpuHistory.length > 1 ? (
                  <div className="h-[130px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={cpuHistory} margin={{ top: 5, right: 5, left: 5, bottom: 0 }}>
                        <defs>
                          <linearGradient id="systemCpuFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#ff5c8a" stopOpacity={0.3} />
                            <stop offset="100%" stopColor="#ff5c8a" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#ffffff08" vertical={false} />
                        <XAxis dataKey="time" hide />
                        <YAxis domain={[0, 100]} hide />
                        <Tooltip
                          contentStyle={{
                            background: '#0b0e12',
                            border: '1px solid #2b2f38',
                            borderRadius: 5,
                            fontSize: 10,
                          }}
                          labelFormatter={() => ''}
                          formatter={(value) => [`${Number(value ?? 0).toFixed(1)}%`, 'CPU']}
                        />
                        <Area
                          type="monotone"
                          dataKey="cpu"
                          stroke="#ff5c8a"
                          strokeWidth={1.5}
                          fill="url(#systemCpuFill)"
                          isAnimationActive={false}
                          dot={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-[130px] items-center justify-center font-mono text-[9px] text-subtle">
                    Collecting CPU samples...
                  </div>
                )}
              </div>
              <div className="border-t border-line/70 p-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {data.cpu.cores.map((core) => (
                    <CoreBar key={core.index} index={core.index} usage={core.usagePercent} />
                  ))}
                </div>
                <div className="mt-3 border-t border-line/50 pt-3">
                  <div className="mb-2 flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">
                    <Thermometer className="h-3 w-3" />
                    CPU temperature
                  </div>
                  <TemperatureList readings={data.cpu.temperatures} />
                </div>
              </div>
            </Panel>

            <Panel
              icon={MemoryStick}
              title="Memory"
              description="Physical memory and swap"
              right={
                <div className="text-right">
                  <div className="font-mono text-[24px] font-medium leading-none text-success">
                    {percent(data.memory.usagePercent)}
                  </div>
                  <div className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.07em] text-subtle">
                    {formatBytes(data.memory.usedBytes)} / {formatBytes(data.memory.totalBytes)}
                  </div>
                </div>
              }
            >
              <div className="space-y-4 p-4">
                <div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]">
                    <div
                      className={cn(
                        'h-full rounded-full transition-[width] duration-500',
                        data.memory.usagePercent >= 90
                          ? 'bg-danger'
                          : data.memory.usagePercent >= 75
                            ? 'bg-warning'
                            : 'bg-success',
                      )}
                      style={{ width: `${Math.min(100, data.memory.usagePercent)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between font-mono text-[9px] text-subtle">
                    <span>{formatBytes(data.memory.availableBytes)} available</span>
                    <span>{formatBytes(data.memory.cachedBytes)} cache</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <MemoryRow label="Used" value={formatBytes(data.memory.usedBytes)} />
                  <MemoryRow label="Free" value={formatBytes(data.memory.freeBytes)} />
                  <MemoryRow label="Buffers" value={formatBytes(data.memory.buffersBytes)} />
                  <MemoryRow label="Cached" value={formatBytes(data.memory.cachedBytes)} />
                  <MemoryRow
                    label="Swap used"
                    value={`${formatBytes(data.memory.swapUsedBytes)} / ${formatBytes(
                      data.memory.swapTotalBytes,
                    )}`}
                  />
                  <MemoryRow
                    label="RAM temp"
                    value={
                      data.memory.temperatures.length > 0
                        ? tempText(
                            Math.max(...data.memory.temperatures.map((entry) => entry.celsius)),
                          )
                        : 'No sensor'
                    }
                  />
                </div>
                <div className="border-t border-line/50 pt-3">
                  <div className="mb-2 flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">
                    <Thermometer className="h-3 w-3" />
                    Memory sensors
                  </div>
                  <TemperatureList readings={data.memory.temperatures} />
                </div>
              </div>
            </Panel>
          </div>

          <Panel
            icon={HardDrive}
            title="Disks"
            description="Connected disks, mounted filesystems, usage, and drive temperature"
            className="mt-4"
            right={
              <div className="flex items-center gap-1.5 font-mono text-[8.5px] text-subtle">
                <Layers className="h-3 w-3" />
                {data.disks.length} {data.disks.length === 1 ? 'device' : 'devices'}
              </div>
            }
          >
            {data.disks.length > 0 ? (
              <div className="divide-y divide-line/50">
                {data.disks.map((disk) => (
                  <DiskUsageRow
                    key={`${disk.device}-${disk.mountpoint ?? 'unmounted'}`}
                    disk={disk}
                  />
                ))}
              </div>
            ) : (
              <div className="px-4 py-10 text-center text-[11px] text-subtle">
                No connected disks were reported by Linux.
              </div>
            )}
          </Panel>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Panel
              icon={CircuitBoard}
              title="Hardware"
              description="Machine and firmware identity"
            >
              <div className="px-4 py-2">
                <HardwareLine label="CPU model" value={data.cpu.model} />
                <HardwareLine
                  label="System"
                  value={[data.hardware.systemVendor, data.hardware.systemModel]
                    .filter(Boolean)
                    .join(' ')}
                />
                <HardwareLine
                  label="Board"
                  value={[data.hardware.boardVendor, data.hardware.boardModel]
                    .filter(Boolean)
                    .join(' ')}
                />
                <HardwareLine
                  label="BIOS"
                  value={[data.hardware.biosVendor, data.hardware.biosVersion]
                    .filter(Boolean)
                    .join(' ')}
                />
                <HardwareLine label="BIOS date" value={data.hardware.biosDate} />
                <HardwareLine label="Architecture" value={data.hardware.arch} />
                <HardwareLine label="Node" value={data.hardware.nodeVersion} />
                <HardwareLine
                  label="Load average"
                  value={data.loadAverage.map((value) => value.toFixed(2)).join(' / ')}
                />
              </div>
            </Panel>

            <Panel
              icon={Thermometer}
              title="Thermal sensors"
              description="All CPU, memory, and disk readings exposed by Linux"
            >
              <div className="space-y-4 p-4">
                <div>
                  <div className="mb-2 font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">
                    CPU
                  </div>
                  <TemperatureList readings={data.cpu.temperatures} />
                </div>
                <div>
                  <div className="mb-2 font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">
                    Memory
                  </div>
                  <TemperatureList readings={data.memory.temperatures} />
                </div>
                <div>
                  <div className="mb-2 font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">
                    Disks
                  </div>
                  {data.disks.some((disk) => disk.temperatureC !== null) ? (
                    <div className="flex flex-wrap gap-1.5">
                      {data.disks
                        .filter((disk) => disk.temperatureC !== null)
                        .map((disk) => (
                          <span
                            key={disk.device}
                            className="inline-flex items-center gap-1.5 rounded-[4px] border border-line bg-white/[0.02] px-2 py-1 font-mono text-[9px]"
                          >
                            <span className="max-w-[150px] truncate text-subtle">
                              {disk.model ?? disk.device}
                            </span>
                            <span className={temperatureTone(disk.temperatureC ?? 0)}>
                              {tempText(disk.temperatureC)}
                            </span>
                          </span>
                        ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-subtle">
                      No disk temperature sensors are exposed. Load the drivetemp module for SATA
                      drives or use NVMe sysfs.
                    </span>
                  )}
                </div>
              </div>
            </Panel>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-panel/40 px-3 py-2.5 font-mono text-[9px] text-subtle">
            <span className="inline-flex items-center gap-1.5">
              <Server className="h-3 w-3" />
              {data.hardware.hostname}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="h-3 w-3" />
              Sample {new Date(data.sampledAt).toLocaleTimeString()} · {timeZone}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3 w-3" />
              Refreshes every 2 seconds
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function SummaryValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-subtle">{label}</div>
      <div className="mt-1 max-w-[220px] truncate text-[10.5px] text-muted" title={value}>
        {value}
      </div>
    </div>
  );
}

function MemoryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[4px] border border-line/60 bg-white/[0.015] px-2.5 py-2">
      <div className="font-mono text-[8px] uppercase tracking-[0.06em] text-subtle">{label}</div>
      <div className="mt-1 truncate font-mono text-[10px] text-muted">{value}</div>
    </div>
  );
}
