import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Database,
  Download,
  HardDrive,
  KeyRound,
  LockKeyhole,
  LogOut,
  MemoryStick,
  RotateCcw,
  Save,
  ServerCog,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import type { ManagerSettings } from '@server-manager/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useManagerSettings, useOverview } from '@/hooks/use-queries';
import { useUpdateSettings } from '@/hooks/use-project-actions';
import { api } from '@/lib/api';
import { formatBytes, formatUptime } from '@/lib/utils';

export function SettingsPage() {
  const overview = useOverview();
  const settingsQuery = useManagerSettings();
  const updateSettings = useUpdateSettings();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = React.useState<ManagerSettings | null>(null);
  const [preparingBackup, setPreparingBackup] = React.useState(false);

  React.useEffect(() => {
    if (settingsQuery.data) setForm(settingsQuery.data);
  }, [settingsQuery.data]);

  const set = <K extends keyof ManagerSettings>(key: K, value: ManagerSettings[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    await updateSettings.mutateAsync(form);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const prepareBackup = async () => {
    if (preparingBackup) return;
    setPreparingBackup(true);
    try {
      const dump = await api.settings.prepareDatabaseDump();
      const anchor = document.createElement('a');
      anchor.href = dump.downloadUrl;
      anchor.download = dump.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      toast.error('Database backup failed', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    } finally {
      setPreparingBackup(false);
    }
  };

  const daemon = overview.data?.daemon;
  const system = overview.data?.system;

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Daemon status, retention limits, process supervision defaults, and operator security."
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <CardTitle>Log retention &amp; rotation</CardTitle>
              <p className="mt-0.5 text-[10.5px] leading-5 text-subtle">
                Application logs live on disk and are indexed in MySQL. Server-manager rotates active files
                with copy-truncate so running processes keep their append handles.
              </p>
            </CardHeader>
            <CardContent className="p-4">
              {!form ? (
                <div className="py-8 text-center text-[11px] text-subtle">Loading settings…</div>
              ) : (
                <form onSubmit={(event) => void save(event)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="retention" hint="1–365 days">
                        Log retention
                      </Label>
                      <Input
                        id="retention"
                        type="number"
                        min={1}
                        max={365}
                        value={form.logRetentionDays}
                        onChange={(event) => set('logRetentionDays', Number(event.target.value))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="max-files" hint="rotated copies">
                        Files per stream
                      </Label>
                      <Input
                        id="max-files"
                        type="number"
                        min={1}
                        max={100}
                        value={form.logMaxFiles}
                        onChange={(event) => set('logMaxFiles', Number(event.target.value))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="max-size" hint="per file">
                        Rotate after
                      </Label>
                      <div className="relative">
                        <Input
                          id="max-size"
                          type="number"
                          min={1}
                          max={500}
                          value={Math.round(form.logMaxFileBytes / (1024 * 1024))}
                          onChange={(event) =>
                            set(
                              'logMaxFileBytes',
                              Math.max(1, Number(event.target.value)) * 1024 * 1024,
                            )
                          }
                          className="pr-10"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[9px] text-subtle">
                          MiB
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="metric-retention" hint="1–2160 hours">
                        Metrics retention
                      </Label>
                      <div className="relative">
                        <Input
                          id="metric-retention"
                          type="number"
                          min={1}
                          max={2160}
                          value={form.metricsRetentionHours}
                          onChange={(event) =>
                            set('metricsRetentionHours', Number(event.target.value))
                          }
                          className="pr-14"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[9px] text-subtle">
                          hours
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="h-px bg-line/70" />

                  <div className="flex items-center justify-between gap-4 rounded-md border border-line px-3.5 py-3">
                    <div>
                      <Label className="normal-case tracking-normal text-[12px] text-ink">
                        Automatic restarts
                      </Label>
                      <p className="mt-1 text-[10.5px] leading-5 text-subtle">
                        Allow the supervisor to restart crashed processes according to each project
                        policy.
                      </p>
                    </div>
                    <Switch
                      checked={form.autoRestartEnabled}
                      onCheckedChange={(checked) => set('autoRestartEnabled', checked)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="stop-timeout" hint="SIGTERM → SIGKILL">
                      Default graceful stop timeout
                    </Label>
                    <div className="relative max-w-[240px]">
                      <Input
                        id="stop-timeout"
                        type="number"
                        min={500}
                        max={120000}
                        step={500}
                        value={form.defaultStopTimeoutMs}
                        onChange={(event) =>
                          set('defaultStopTimeoutMs', Number(event.target.value))
                        }
                        className="pr-10"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[9px] text-subtle">
                        ms
                      </span>
                    </div>
                    <p className="text-[9.5px] leading-4 text-subtle">
                      New projects inherit this value. Existing projects keep their own timeout.
                    </p>
                  </div>

                  <div className="flex justify-end border-t border-line pt-4">
                    <Button type="submit" disabled={updateSettings.isPending}>
                      {updateSettings.isPending ? (
                        <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Save settings
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <CardTitle>Security posture</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-4">
              <SecurityRow
                icon={LockKeyhole}
                title="Localhost binding"
                value={daemon ? `${daemon.host}:${daemon.port}` : '-'}
                ok={daemon?.host === '127.0.0.1' || daemon?.host === 'localhost'}
                note={
                  daemon?.host === '127.0.0.1' || daemon?.host === 'localhost'
                    ? 'Only reachable from this machine unless proxied.'
                    : 'The daemon is bound to a non-loopback address. Ensure a firewall and TLS proxy protect it.'
                }
              />
              <SecurityRow
                icon={KeyRound}
                title="Authentication"
                value="bcrypt + MySQL sessions"
                ok
                note="Single operator account. Session cookies are httpOnly and SameSite=strict."
              />
              <SecurityRow
                icon={ShieldCheck}
                title="Environment secrets"
                value="AES-256-GCM at rest"
                ok
                note="Secrets are masked in API responses and redacted from captured output."
              />
              <SecurityRow
                icon={ShieldCheck}
                title="Command execution"
                value="spawn without a shell"
                ok
                note="Shell metacharacters are rejected. Signalling requires PID + start-time + session validation."
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <div className="flex items-center justify-between">
                <CardTitle>Daemon</CardTitle>
                <span className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-success">
                  <span className="h-1 w-1 rounded-full bg-success" /> online
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <SettingRow icon={ServerCog} label="Version" value={daemon?.version ?? '-'} />
              <SettingRow icon={Cpu} label="PID" value={daemon ? String(daemon.pid) : '-'} />
              <SettingRow
                icon={Timer}
                label="Uptime"
                value={daemon ? formatUptime(daemon.uptimeSeconds) : '-'}
              />
              <SettingRow
                icon={RotateCcw}
                label="Shutdown mode"
                value={daemon?.shutdownMode ?? '-'}
              />
              <SettingRow
                icon={Database}
                label="Database"
                value="MySQL · connected"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <CardTitle>Database backup</CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => void prepareBackup()}
                disabled={preparingBackup}
              >
                {preparingBackup ? (
                  <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {preparingBackup ? 'Preparing backup' : 'Download SQL backup'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <CardTitle>Host</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <SettingRow icon={ServerCog} label="Platform" value={system?.platform ?? '-'} />
              <SettingRow icon={Cpu} label="Architecture" value={system?.arch ?? '-'} />
              <SettingRow icon={Cpu} label="CPU cores" value={system ? String(system.cpuCores) : '-'} />
              <SettingRow
                icon={MemoryStick}
                label="Memory"
                value={
                  system
                    ? `${formatBytes(system.memoryUsedBytes)} / ${formatBytes(system.memoryTotalBytes)}`
                    : '-'
                }
              />
              <SettingRow
                icon={HardDrive}
                label="Node runtime"
                value={system?.nodeVersion ?? '-'}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line/70 pb-3.5">
              <CardTitle>Operator</CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-elevated text-[11px] font-semibold uppercase text-muted">
                  {user?.username.slice(0, 2) ?? 'AD'}
                </div>
                <div>
                  <div className="text-[12px] font-medium text-ink">{user?.username}</div>
                  <div className="text-[10px] text-subtle">Administrator</div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto"
                  onClick={() => void handleLogout()}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="rounded-lg border border-line/70 bg-panel/40 p-4">
            <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-subtle">Server-manager</div>
            <p className="mt-2 text-[10.5px] leading-5 text-subtle">
              A self-hosted Git deployment and process manager. One systemd user service, one
              daemon, many supervised applications.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SecurityRow({
  icon: Icon,
  title,
  value,
  note,
  ok,
}: {
  icon: typeof ShieldCheck;
  title: string;
  value: string;
  note: string;
  ok: boolean;
}) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded border border-line bg-elevated">
        <Icon className="h-3 w-3 text-subtle" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-muted">{title}</span>
          <span
            className={`font-mono text-[9px] ${ok ? 'text-success/80' : 'text-warning'}`}
          >
            {value}
          </span>
        </div>
        <p className="mt-0.5 text-[9.5px] leading-[1.7] text-subtle">{note}</p>
      </div>
    </div>
  );
}

function SettingRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof ServerCog;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-line/50 px-4 py-2.5 last:border-b-0">
      <Icon className="h-3.5 w-3.5 shrink-0 text-subtle/60" />
      <span className="text-[10px] text-subtle">{label}</span>
      <span className="ml-auto max-w-[60%] truncate text-right font-mono text-[10px] text-muted">
        {value}
      </span>
    </div>
  );
}
