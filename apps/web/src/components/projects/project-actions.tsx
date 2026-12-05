import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  RotateCcw,
  ScrollText,
  Settings2,
  Square,
  UploadCloud,
} from 'lucide-react';
import type { ProjectDto } from '@process-manager/shared';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { DeployDialog } from '@/components/projects/deploy-dialog';
import { useProjectLifecycleAction } from '@/hooks/use-project-actions';
import { cn } from '@/lib/utils';

interface ProjectActionsProps {
  project: ProjectDto;
  variant?: 'icons' | 'buttons';
  className?: string;
  onSettings?: () => void;
  onLogs?: () => void;
}

export function ProjectActions({
  project,
  variant = 'icons',
  className,
  onSettings,
  onLogs,
}: ProjectActionsProps) {
  const navigate = useNavigate();
  const action = useProjectLifecycleAction();
  const [deployOpen, setDeployOpen] = React.useState(false);

  const isRunning = project.runtime.status === 'running' || project.runtime.status === 'starting';
  const isBusy = project.runtime.status === 'starting' || project.runtime.status === 'stopping';
  const pendingAction = action.isPending ? action.variables?.action : undefined;

  const perform = (actionName: 'start' | 'stop' | 'restart') =>
    action.mutate({ projectId: project.id, action: actionName });

  const openSettings = () => {
    if (onSettings) onSettings();
    else navigate(`/projects/${project.id}?tab=configuration`);
  };
  const openLogs = () => {
    if (onLogs) onLogs();
    else navigate(`/projects/${project.id}?tab=logs`);
  };

  const controls = [
    {
      key: 'start' as const,
      label: 'Start',
      icon: Play,
      show: !isRunning,
      disabled: isBusy,
    },
    {
      key: 'stop' as const,
      label: 'Stop',
      icon: Square,
      show: isRunning,
      disabled: isBusy,
    },
    {
      key: 'restart' as const,
      label: 'Restart',
      icon: RotateCcw,
      show: true,
      disabled: !isRunning || isBusy,
    },
    {
      key: 'deploy' as const,
      label: 'Deploy',
      icon: UploadCloud,
      show: true,
      disabled: false,
    },
  ];

  if (variant === 'buttons') {
    return (
      <>
        <div className={cn('flex flex-wrap items-center gap-2', className)}>
          {controls
            .filter((control) => control.show)
            .map((control) => (
              <Button
                key={control.key}
                variant={control.key === 'deploy' ? 'default' : 'secondary'}
                size="sm"
                disabled={control.disabled || action.isPending}
                onClick={() => {
                  if (control.key === 'deploy') {
                    setDeployOpen(true);
                  } else perform(control.key);
                }}
              >
                {pendingAction === control.key ? (
                  <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
                ) : (
                  <control.icon className="h-3.5 w-3.5" />
                )}
                {control.label}
              </Button>
            ))}
          <Button variant="outline" size="sm" onClick={openLogs}>
            <ScrollText className="h-3.5 w-3.5" />
            Logs
          </Button>
          <Button variant="outline" size="sm" onClick={openSettings}>
            <Settings2 className="h-3.5 w-3.5" />
            Settings
          </Button>
        </div>
        <DeployDialog project={project} open={deployOpen} onOpenChange={setDeployOpen} />
      </>
    );
  }

  return (
    <>
      <div className={cn('flex items-center justify-end gap-0.5', className)}>
        {controls
          .filter((control) => control.show)
          .map((control) => (
            <Tooltip key={control.key}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={control.disabled || action.isPending}
                  onClick={() => {
                    if (control.key === 'deploy') {
                      setDeployOpen(true);
                    } else perform(control.key);
                  }}
                  aria-label={control.label}
                >
                  {pendingAction === control.key ? (
                    <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
                  ) : (
                    <control.icon className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{control.label}</TooltipContent>
            </Tooltip>
          ))}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={openLogs} aria-label="View logs">
              <ScrollText className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Logs</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={openSettings} aria-label="Project settings">
              <Settings2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Settings</TooltipContent>
        </Tooltip>
      </div>
      <DeployDialog project={project} open={deployOpen} onOpenChange={setDeployOpen} />
    </>
  );
}
