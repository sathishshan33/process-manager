import * as React from 'react';
import { Cpu, FolderOpen, GitBranch, MemoryStick, Plus, Trash2 } from 'lucide-react';
import type {
  GitBranch as GitBranchType,
  ProjectCreateInput,
  ProjectDto,
  ProjectSourceType,
  ResourceLimitInput,
  RestartPolicy,
  RuntimeType,
} from '@server-manager/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { SectionCard } from '@/components/projects/section-card';
import { useCreateProject } from '@/hooks/use-project-actions';
import { useResourceControl } from '@/hooks/use-queries';
import { cn } from '@/lib/utils';

type EnvRow = { key: string; value: string };

interface ProjectFormValue {
  name: string;
  sourceType: ProjectSourceType;
  repositoryUrl: string;
  branch: string;
  installDirectory: string;
  runtimeType: RuntimeType;
  installCommand: string;
  buildCommand: string;
  startCommand: string;
  port: string;
  environmentVariables: Record<string, string>;
  restartPolicy: RestartPolicy;
  maxRestarts: number;
  restartDelayMs: number;
  stopTimeoutMs: number;
  installOnDeploy: boolean;
  cpuCores: string;
  cpuPerCorePercent: string;
  memoryLimitMb: string;
}

const RUNTIME_DEFAULTS: Record<RuntimeType, { install: string; start: string }> = {
  node: { install: 'npm install', start: 'npm start' },
  python: { install: 'pip install -r requirements.txt', start: 'python main.py' },
  bun: { install: 'bun install', start: 'bun start' },
  other: { install: '', start: '' },
};

function projectToValue(project?: ProjectDto): ProjectFormValue {
  return {
    name: project?.name ?? '',
    sourceType: project?.sourceType ?? 'git',
    repositoryUrl: project?.repositoryUrl ?? '',
    branch: project?.branch ?? 'main',
    installDirectory: project?.installDirectory ?? '',
    runtimeType: project?.runtimeType ?? 'node',
    installCommand: project?.installCommand ?? RUNTIME_DEFAULTS.node.install,
    buildCommand: project?.buildCommand ?? '',
    startCommand: project?.startCommand ?? RUNTIME_DEFAULTS.node.start,
    port: project?.port ? String(project.port) : '',
    environmentVariables: project?.environmentVariables ?? {},
    restartPolicy: project?.restartPolicy ?? 'on-failure',
    maxRestarts: project?.maxRestarts ?? 5,
    restartDelayMs: project?.restartDelayMs ?? 2000,
    stopTimeoutMs: project?.stopTimeoutMs ?? 10000,
    installOnDeploy: project?.installOnDeploy ?? true,
    cpuCores: project?.resourceLimits?.cpuCores != null ? String(project.resourceLimits.cpuCores) : '',
    cpuPerCorePercent:
      project?.resourceLimits?.cpuPerCorePercent != null
        ? String(project.resourceLimits.cpuPerCorePercent)
        : '',
    memoryLimitMb:
      project?.resourceLimits?.memoryMaxBytes != null
        ? String(Math.round(project.resourceLimits.memoryMaxBytes / (1024 * 1024)))
        : '',
  };
}

export function ProjectForm({
  project,
  branchOptions = [],
  submitLabel,
  onSubmit,
  onCancel,
  isSubmitting,
  className,
}: {
  project?: ProjectDto;
  branchOptions?: GitBranchType[];
  submitLabel?: string;
  onSubmit: (input: ProjectCreateInput) => Promise<void> | void;
  onCancel?: () => void;
  isSubmitting?: boolean;
  className?: string;
}) {
  const initial = React.useMemo(() => projectToValue(project), [project]);
  const [values, setValues] = React.useState<ProjectFormValue>(initial);
  const [envRows, setEnvRows] = React.useState<EnvRow[]>(() =>
    Object.entries(initial.environmentVariables).map(([key, value]) => ({ key, value })),
  );
  const [error, setError] = React.useState<string | null>(null);
  const resourceControl = useResourceControl();
  const previewCores = values.cpuCores.trim() ? Number(values.cpuCores) : null;
  const previewPerCore = values.cpuPerCorePercent.trim()
    ? Number(values.cpuPerCorePercent)
    : 100;
  const previewQuotaPercent =
    previewCores !== null &&
    Number.isFinite(previewCores) &&
    Number.isFinite(previewPerCore)
      ? Math.round(previewCores * previewPerCore * 10) / 10
      : null;
  const previewMemoryMbRaw = values.memoryLimitMb.trim() ? Number(values.memoryLimitMb) : null;
  const previewMemoryMb =
    previewMemoryMbRaw !== null && Number.isFinite(previewMemoryMbRaw)
      ? previewMemoryMbRaw
      : null;

  const update = <K extends keyof ProjectFormValue>(key: K, value: ProjectFormValue[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const changeRuntime = (runtime: RuntimeType) => {
    setValues((current) => {
      const previousDefaults = RUNTIME_DEFAULTS[current.runtimeType];
      const nextDefaults = RUNTIME_DEFAULTS[runtime];
      return {
        ...current,
        runtimeType: runtime,
        installCommand:
          !current.installCommand || current.installCommand === previousDefaults.install
            ? nextDefaults.install
            : current.installCommand,
        startCommand:
          !current.startCommand || current.startCommand === previousDefaults.start
            ? nextDefaults.start
            : current.startCommand,
      };
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!values.name.trim()) return setError('Project name is required.');
    if (values.sourceType === 'git' && !values.repositoryUrl.trim()) {
      return setError('Git repository URL is required for Git projects.');
    }
    if (!values.installDirectory.trim()) {
      return setError(
        values.sourceType === 'local'
          ? 'Local project directory is required.'
          : 'Installation directory is required.',
      );
    }
    if (!values.startCommand.trim()) return setError('Start command is required.');
    const environmentVariables: Record<string, string> = {};
    for (const row of envRows) {
      const key = row.key.trim();
      if (!key) continue;
      environmentVariables[key] = row.value;
    }
    const port = values.port.trim() ? Number(values.port) : null;
    if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
      return setError('Port must be an integer between 1 and 65535.');
    }
    const coresInput = values.cpuCores.trim();
    const perCoreInput = values.cpuPerCorePercent.trim();
    const memoryInput = values.memoryLimitMb.trim();
    let resourceLimits: ResourceLimitInput | null = null;
    if (coresInput || perCoreInput || memoryInput) {
      const cores = coresInput ? Number(coresInput) : null;
      if (cores !== null && (!Number.isFinite(cores) || cores < 0.1 || cores > 128)) {
        return setError('CPU cores must be between 0.1 and 128.');
      }
      const perCore = perCoreInput ? Number(perCoreInput) : null;
      if (perCore !== null && (!Number.isInteger(perCore) || perCore < 1 || perCore > 100)) {
        return setError('Max usage per core must be a whole number between 1 and 100.');
      }
      if (perCore !== null && cores === null) {
        return setError('Set the CPU core budget before configuring a per-core ceiling.');
      }
      if (cores !== null && cores * (perCore ?? 100) < 1) {
        return setError('CPU budget must be at least 1% of a core (cores × per-core ceiling).');
      }
      const memoryMb = memoryInput ? Number(memoryInput) : null;
      if (
        memoryMb !== null &&
        (!Number.isFinite(memoryMb) || memoryMb < 16 || memoryMb > 1024 * 1024)
      ) {
        return setError('Memory limit must be between 16 MB and 1 TB.');
      }
      resourceLimits = {
        cpuCores: cores,
        cpuPerCorePercent: cores === null ? null : (perCore ?? 100),
        memoryMaxBytes: memoryMb === null ? null : Math.round(memoryMb * 1024 * 1024),
      };
    }
    const payload: ProjectCreateInput = {
      name: values.name.trim(),
      ...(project ? {} : { sourceType: values.sourceType }),
      repositoryUrl:
        values.sourceType === 'git' ? values.repositoryUrl.trim() : undefined,
      branch:
        values.sourceType === 'git' ? values.branch.trim() || 'main' : 'local',
      installDirectory: values.installDirectory.trim(),
      runtimeType: values.runtimeType,
      installCommand: values.installCommand.trim() || null,
      buildCommand: values.buildCommand.trim() || null,
      startCommand: values.startCommand.trim(),
      environmentVariables,
      port,
      restartPolicy: values.restartPolicy,
      maxRestarts: values.maxRestarts,
      restartDelayMs: values.restartDelayMs,
      stopTimeoutMs: values.stopTimeoutMs,
      installOnDeploy: values.installOnDeploy,
      resourceLimits,
    };
    try {
      await onSubmit(payload);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not save project.');
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className={cn('space-y-5', className)}>
      <SectionCard
        title="Source & location"
        description={
          values.sourceType === 'git'
            ? 'Git projects clone into SERVER_MANAGER_PROJECTS_ROOT and pull the selected branch on every deploy.'
            : 'Local projects use an existing folder directly. Corral runs install/build/start commands but never clones, fetches, or pulls.'
        }
      >
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                value: 'git' as const,
                title: 'Git repository',
                copy: 'Clone under the projects root and deploy branches.',
                icon: GitBranch,
              },
              {
                value: 'local' as const,
                title: 'Local folder',
                copy: 'Use an existing checkout or any server folder.',
                icon: FolderOpen,
              },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={Boolean(project)}
              onClick={() => update('sourceType', option.value)}
              className={cn(
                'rounded-md border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70',
                values.sourceType === option.value
                  ? 'border-accent/35 bg-accent/[0.06]'
                  : 'border-line bg-white/[0.015] hover:border-line-strong',
              )}
            >
              <div className="flex items-center gap-2">
                <option.icon
                  className={cn(
                    'h-3.5 w-3.5',
                    values.sourceType === option.value ? 'text-accent' : 'text-subtle',
                  )}
                />
                <span className="text-[11.5px] font-medium text-ink">{option.title}</span>
              </div>
              <p className="mt-1 text-[9.5px] leading-4 text-subtle">{option.copy}</p>
            </button>
          ))}
        </div>
        {project ? (
          <p className="text-[9.5px] text-subtle">
            Source type is fixed after registration. You can change the directory below while the
            application is stopped.
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project name" required>
            <Input
              value={values.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="My API"
              autoComplete="off"
            />
          </Field>
          <Field label="Runtime" required>
            <Select value={values.runtimeType} onValueChange={(value) => changeRuntime(value as RuntimeType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="node">Node.js</SelectItem>
                <SelectItem value="python">Python</SelectItem>
                <SelectItem value="bun">Bun</SelectItem>
                <SelectItem value="other">Custom / other</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>

        {values.sourceType === 'git' ? (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px]">
            <Field label="Git repository" required hint="HTTPS, SSH, or git@host:path">
              <Input
                value={values.repositoryUrl}
                onChange={(event) => update('repositoryUrl', event.target.value)}
                placeholder="https://github.com/user/my-api.git"
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <Field label="Branch" required>
              <Input
                value={values.branch}
                onChange={(event) => update('branch', event.target.value)}
                placeholder="main"
                list="server-manager-branch-options"
                spellCheck={false}
              />
              <datalist id="server-manager-branch-options">
                {branchOptions.map((branch) => (
                  <option key={branch.name} value={branch.name} />
                ))}
              </datalist>
            </Field>
          </div>
        ) : null}

        <Field
          label={values.sourceType === 'local' ? 'Project directory' : 'Installation directory'}
          required
          hint={
            values.sourceType === 'local'
              ? 'Absolute path to an existing folder'
              : 'Inside SERVER_MANAGER_PROJECTS_ROOT'
          }
        >
          <Input
            value={values.installDirectory}
            onChange={(event) => update('installDirectory', event.target.value)}
            placeholder={
              values.sourceType === 'local'
                ? '/home/sathishshan/projects/my-api'
                : '$HOME/Server/my-api'
            }
            spellCheck={false}
            className="font-mono text-[12px]"
          />
        </Field>
        {values.sourceType === 'local' ? (
          <p className="rounded-md border border-line/70 bg-white/[0.015] px-3 py-2 text-[10px] leading-5 text-subtle">
            The folder must already exist on the server and be readable by the daemon user. Git is
            optional; existing Git metadata is shown read-only but will not be updated automatically.
          </p>
        ) : null}
      </SectionCard>

      <SectionCard
        title="Commands"
        description="Commands run directly through spawn, never through a shell. Pipes, &&, and redirections are rejected."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Install command" hint="Optional">
            <Input
              value={values.installCommand}
              onChange={(event) => update('installCommand', event.target.value)}
              placeholder="npm install"
              spellCheck={false}
              className="font-mono text-[12px]"
            />
          </Field>
          <Field label="Build command" hint="Optional">
            <Input
              value={values.buildCommand}
              onChange={(event) => update('buildCommand', event.target.value)}
              placeholder="npm run build"
              spellCheck={false}
              className="font-mono text-[12px]"
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_150px]">
          <Field label="Start command" required>
            <Input
              value={values.startCommand}
              onChange={(event) => update('startCommand', event.target.value)}
              placeholder="npm start"
              spellCheck={false}
              className="font-mono text-[12px]"
            />
          </Field>
          <Field label="Port" hint="Optional">
            <Input
              value={values.port}
              onChange={(event) => update('port', event.target.value)}
              placeholder="3000"
              inputMode="numeric"
              className="font-mono text-[12px]"
            />
          </Field>
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-line px-3.5 py-3">
          <span>
            <span className="block text-[12px] text-ink">Install dependencies on every deploy</span>
            <span className="mt-0.5 block text-[11px] text-subtle">
              You can override this per deployment.
            </span>
          </span>
          <Switch
            checked={values.installOnDeploy}
            onCheckedChange={(checked) => update('installOnDeploy', checked)}
          />
        </label>
      </SectionCard>

      <SectionCard
        title="Environment variables"
        description="Values are encrypted at rest with AES-256-GCM, masked in the API, and redacted from logs."
      >
        <div className="space-y-2">
          {envRows.length === 0 ? (
            <div className="rounded-md border border-dashed border-line px-4 py-5 text-center text-[11.5px] text-subtle">
              No environment variables configured.
            </div>
          ) : (
            envRows.map((row, index) => (
              <div key={index} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <Input
                  aria-label={`Environment variable ${index + 1} name`}
                  value={row.key}
                  onChange={(event) =>
                    setEnvRows((rows) =>
                      rows.map((entry, entryIndex) =>
                        entryIndex === index ? { ...entry, key: event.target.value } : entry,
                      ),
                    )
                  }
                  placeholder="KEY"
                  spellCheck={false}
                  className="font-mono text-[12px] sm:w-[38%]"
                />
                <Input
                  aria-label={`Environment variable ${index + 1} value`}
                  value={row.value}
                  onChange={(event) =>
                    setEnvRows((rows) =>
                      rows.map((entry, entryIndex) =>
                        entryIndex === index ? { ...entry, value: event.target.value } : entry,
                      ),
                    )
                  }
                  placeholder="value"
                  spellCheck={false}
                  className="font-mono text-[12px]"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="self-end shrink-0 sm:mt-0.5 sm:self-auto"
                  onClick={() => setEnvRows((rows) => rows.filter((_, i) => i !== index))}
                  aria-label="Remove environment variable"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEnvRows((rows) => [...rows, { key: '', value: '' }])}
          >
            <Plus className="h-3.5 w-3.5" />
            Add variable
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Process supervision"
        description="Controls how Server-manager restarts the application after unexpected exits."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Restart policy">
            <Select
              value={values.restartPolicy}
              onValueChange={(value) => update('restartPolicy', value as RestartPolicy)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="on-failure">On failure</SelectItem>
                <SelectItem value="always">Always</SelectItem>
                <SelectItem value="never">Never</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Max restarts">
            <Input
              type="number"
              min={0}
              max={100}
              value={values.maxRestarts}
              onChange={(event) => update('maxRestarts', Number(event.target.value))}
            />
          </Field>
          <Field label="Restart delay (ms)">
            <Input
              type="number"
              min={0}
              max={300000}
              value={values.restartDelayMs}
              onChange={(event) => update('restartDelayMs', Number(event.target.value))}
            />
          </Field>
        </div>
        <Field
          label="Graceful stop timeout (ms)"
          hint="SIGTERM, then SIGKILL after this timeout"
        >
          <Input
            type="number"
            min={500}
            max={120000}
            value={values.stopTimeoutMs}
            onChange={(event) => update('stopTimeoutMs', Number(event.target.value))}
            className="sm:max-w-[220px]"
          />
        </Field>
        <div className="flex items-center gap-2 text-[10.5px] leading-5 text-subtle">
          <GitBranch className="h-3.5 w-3.5 shrink-0" />
          Deployments run from the configured branch and are recorded with the resolved commit hash.
        </div>
      </SectionCard>

      <SectionCard
        title="Resource limits"
        description="Hard CPU and memory caps enforced with Linux cgroups v2. Leave fields empty for no limit."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="CPU cores" hint="Fractional allowed — 0.5 is half a core">
            <Input
              type="number"
              min={0.1}
              max={128}
              step={0.1}
              value={values.cpuCores}
              onChange={(event) => update('cpuCores', event.target.value)}
              placeholder="Unlimited"
              className="font-mono text-[12px]"
            />
          </Field>
          <Field label="Max usage per core" hint="1–100% ceiling per core">
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                max={100}
                step={1}
                value={values.cpuPerCorePercent}
                onChange={(event) => update('cpuPerCorePercent', event.target.value)}
                placeholder="100"
                className="font-mono text-[12px]"
              />
              <span className="shrink-0 font-mono text-[11px] text-subtle">%</span>
            </div>
          </Field>
        </div>
        <Field label="Memory limit (MB)" hint="At least 16 MB, at most 1 TB">
          <Input
            type="number"
            min={16}
            max={1024 * 1024}
            step={16}
            value={values.memoryLimitMb}
            onChange={(event) => update('memoryLimitMb', event.target.value)}
            placeholder="Unlimited"
            className="font-mono text-[12px] sm:max-w-[220px]"
          />
        </Field>
        <div className="rounded-md border border-line/70 bg-white/[0.015] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[10px] text-muted">
            <span className="flex items-center gap-1.5">
              <Cpu className="h-3 w-3 text-subtle" />
              CPU quota{' '}
              <span className="text-ink">
                {previewQuotaPercent === null ? 'unlimited' : `${previewQuotaPercent}%`}
              </span>
            </span>
            <span className="flex items-center gap-1.5">
              <MemoryStick className="h-3 w-3 text-subtle" />
              Memory{' '}
              <span className="text-ink">
                {previewMemoryMb === null ? 'unlimited' : `${previewMemoryMb} MB`}
              </span>
            </span>
          </div>
          <p className="mt-1.5 text-[10px] leading-4 text-subtle">
            cgroups enforce one total CPU budget: cores × per-core ceiling. The kernel does not pin
            specific cores. Changes take effect the next time the process starts; deployments inherit
            the limit.
          </p>
        </div>
        {resourceControl.data?.available === false ? (
          <div className="rounded-md border border-warning/25 bg-warning/[0.05] px-3 py-2.5 text-[10px] leading-4 text-warning/90">
            Limits will be saved but cannot be enforced by this daemon: {resourceControl.data.reason}.
          </div>
        ) : null}
      </SectionCard>

      {error ? (
        <div className="rounded-md border border-danger/25 bg-danger/[0.06] px-3.5 py-2.5 text-[11.5px] text-danger/90">
          {error}
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
          ) : null}
          {submitLabel ?? (project ? 'Save changes' : 'Register project')}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label required={required} hint={hint}>
        {label}
      </Label>
      {children}
    </div>
  );
}

export function AddProjectDialog({
  trigger,
  onCreated,
}: {
  trigger: React.ReactNode;
  onCreated?: (project: ProjectDto) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const mutation = useCreateProjectDialog();
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <DialogShell open={open} onOpenChange={setOpen}>
        <div className="border-b border-line px-5 py-4 pr-12">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
            Register a project
          </h2>
          <p className="mt-1 text-[12px] leading-5 text-subtle">
            Server-manager will clone the repository on first deploy. Nothing is written until you deploy.
          </p>
        </div>
        <div className="max-h-[74vh] overflow-y-auto p-5">
          <ProjectForm
            submitLabel="Register project"
            isSubmitting={mutation.isPending}
            onCancel={() => setOpen(false)}
            onSubmit={async (input) => {
              const project = await mutation.mutateAsync(input);
              setOpen(false);
              onCreated?.(project);
            }}
          />
        </div>
      </DialogShell>
    </>
  );
}

function DialogShell({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 p-0">{children}</DialogContent>
    </Dialog>
  );
}

function useCreateProjectDialog() {
  return useCreateProject();
}
