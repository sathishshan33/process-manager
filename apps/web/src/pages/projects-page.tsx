import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Cpu,
  FolderOpen,
  GitBranch,
  MemoryStick,
  Plus,
  Search,
  TriangleAlert,
} from 'lucide-react';
import type { ProjectDto } from '@process-manager/shared';
import { PageHeader } from '@/components/layout/page-header';
import { AddProjectDialog } from '@/components/projects/project-form';
import { ProjectActions } from '@/components/projects/project-actions';
import { RuntimeBadge } from '@/components/projects/runtime-badge';
import { StatusBadge } from '@/components/projects/status-badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useProjects } from '@/hooks/use-queries';
import { cn, formatBytes, formatCpu, relativeTime, repositoryLabel } from '@/lib/utils';

type Filter = 'all' | 'running' | 'stopped' | 'errors';

export function ProjectsPage() {
  const projects = useProjects();
  const navigate = useNavigate();
  const [filter, setFilter] = React.useState<Filter>('all');
  const [search, setSearch] = React.useState('');

  const list = projects.data ?? [];

  const counts = React.useMemo(
    () => ({
      all: list.length,
      running: list.filter(
        (project) =>
          project.runtime.status === 'running' ||
          project.runtime.status === 'starting' ||
          project.runtime.status === 'stopping',
      ).length,
      stopped: list.filter((project) => project.runtime.status === 'stopped').length,
      errors: list.filter((project) => project.runtime.status === 'crashed').length,
    }),
    [list],
  );

  const filtered = list.filter((project) => {
    if (filter === 'running' && !['running', 'starting', 'stopping'].includes(project.runtime.status))
      return false;
    if (filter === 'stopped' && project.runtime.status !== 'stopped') return false;
    if (filter === 'errors' && project.runtime.status !== 'crashed') return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return (
      project.name.toLowerCase().includes(needle) ||
      project.repositoryUrl.toLowerCase().includes(needle) ||
      project.installDirectory.toLowerCase().includes(needle) ||
      project.branch.toLowerCase().includes(needle)
    );
  });

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Inventory"
        title="Projects"
        description="Every application is a child process of the Process-manager daemon. Register repositories, deploy them, and manage their lifecycle here."
        actions={
          <AddProjectDialog
            trigger={
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" />
                New project
              </Button>
            }
            onCreated={(project) => navigate(`/projects/${project.id}`)}
          />
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-panel/60 p-1">
          {(
            [
              ['all', 'All', counts.all],
              ['running', 'Running', counts.running],
              ['stopped', 'Stopped', counts.stopped],
              ['errors', 'Errors', counts.errors],
            ] as const
          ).map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-[11px] font-medium transition-colors',
                filter === value
                  ? 'bg-elevated text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                  : 'text-subtle hover:text-muted',
              )}
            >
              {label}
              <span
                className={cn(
                  'rounded-[3px] px-1.5 py-px font-mono text-[9px]',
                  filter === value ? 'bg-white/[0.07] text-muted' : 'text-subtle/70',
                )}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-[260px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search projects or repositories"
            className="h-8 pl-8 text-[12px]"
          />
        </div>
      </div>

      {projects.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[190px] rounded-lg" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-line bg-panel/50">
          <EmptyState
            icon={filter === 'all' ? Boxes : TriangleAlert}
            title={
              list.length === 0
                ? 'No applications yet'
                : filter === 'errors'
                  ? 'No crashed projects'
                  : 'No projects match this filter'
            }
            description={
              list.length === 0
                ? 'Register a Git repository and Process-manager will take care of cloning, building, and process supervision.'
                : 'Try changing the filter or search query.'
            }
            action={
              list.length === 0 ? (
                <AddProjectDialog
                  trigger={
                    <Button size="sm">
                      <Plus className="h-3.5 w-3.5" />
                      Register a project
                    </Button>
                  }
                />
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFilter('all');
                    setSearch('');
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => (
            <ProjectCard key={project.id} project={project} navigate={navigate} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectCard({
  project,
  navigate,
}: {
  project: ProjectDto;
  navigate: ReturnType<typeof useNavigate>;
}) {
  return (
    <div
      onClick={() => navigate(`/projects/${project.id}`)}
      className="group flex cursor-pointer flex-col rounded-lg border border-line bg-panel/70 p-4 transition-all duration-150 hover:border-line-strong hover:bg-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-elevated font-mono text-[10px] font-medium uppercase text-muted">
            {project.name.slice(0, 2)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium text-ink">{project.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <RuntimeBadge runtime={project.runtimeType} />
              <span className="font-mono text-[9px] text-subtle">:{project.port ?? '-'}</span>
            </div>
          </div>
        </div>
        <StatusBadge status={project.runtime.status} />
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-[10px] text-subtle">
        {project.sourceType === 'local' ? (
          <>
            <FolderOpen className="h-3 w-3 shrink-0" />
            <span className="truncate">{project.installDirectory}</span>
            <span className="shrink-0 rounded border border-line px-1 font-mono text-[8px] uppercase">
              local
            </span>
          </>
        ) : (
          <>
            <GitBranch className="h-3 w-3 shrink-0" />
            <span className="truncate">{repositoryLabel(project.repositoryUrl)}</span>
            <span className="text-subtle/40">·</span>
            <span className="shrink-0 font-mono">{project.branch}</span>
          </>
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 divide-x divide-line/60 rounded-md border border-line/70 bg-[#0a0c0f]/60">
        <div className="px-2.5 py-2">
          <div className="flex items-center gap-1 text-[8.5px] uppercase tracking-[0.05em] text-subtle">
            <Cpu className="h-2.5 w-2.5" /> CPU
          </div>
          <div className="mt-1 font-mono text-[10.5px] text-muted">
            {formatCpu(project.runtime.cpuPercent)}
          </div>
        </div>
        <div className="px-2.5 py-2">
          <div className="flex items-center gap-1 text-[8.5px] uppercase tracking-[0.05em] text-subtle">
            <MemoryStick className="h-2.5 w-2.5" /> Memory
          </div>
          <div className="mt-1 font-mono text-[10.5px] text-muted">
            {formatBytes(project.runtime.memoryBytes)}
          </div>
        </div>
        <div className="px-2.5 py-2">
          <div className="text-[8.5px] uppercase tracking-[0.05em] text-subtle">PID</div>
          <div className="mt-1 font-mono text-[10.5px] text-muted">
            {project.runtime.pid ?? '-'}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-0.5">
        <div className="min-w-0 truncate whitespace-nowrap text-[9.5px] text-subtle">
          {project.lastDeployedAt
            ? `Deployed ${relativeTime(project.lastDeployedAt)}`
            : 'Never deployed'}
        </div>
        <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
          <ProjectActions project={project} />
        </div>
      </div>
    </div>
  );
}
