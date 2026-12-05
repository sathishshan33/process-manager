import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { GitCommitHorizontal, Loader2, RotateCcw } from 'lucide-react';
import type { DeploymentDto } from '@process-manager/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DeploymentStatusBadge } from '@/components/deployments/deployment-status';
import { useRealtime } from '@/hooks/use-realtime';
import { api } from '@/lib/api';
import { cn, compactHash, relativeTime } from '@/lib/utils';

interface Line {
  stream: 'stdout' | 'stderr' | 'system';
  message: string;
  timestamp: string;
}

function parseStoredLogs(raw: string | undefined): Line[] {
  if (!raw) return [];
  const lines: Line[] = [];
  for (const line of raw.split('\n')) {
    if (!line) continue;
    const match = line.match(/^\[(.*?)\] \[(stdout|stderr|system)\] (.*)$/);
    if (match && match[1] && match[2] && match[3] !== undefined) {
      lines.push({
        timestamp: match[1],
        stream: match[2] as Line['stream'],
        message: match[3],
      });
    } else {
      lines.push({ timestamp: new Date().toISOString(), stream: 'system', message: line });
    }
  }
  return lines;
}

export function DeploymentLogDialog({
  deploymentId,
  open,
  onOpenChange,
  onRedeploy,
}: {
  deploymentId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRedeploy?: (deployment: DeploymentDto) => void;
}) {
  const { subscribeDeploymentLogs } = useRealtime();
  const [lines, setLines] = React.useState<Line[]>([]);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const query = useQuery({
    queryKey: ['deployment-detail', deploymentId],
    queryFn: () => api.deployments.get(deploymentId as string),
    enabled: Boolean(deploymentId) && open,
  });

  const deployment = query.data;

  React.useEffect(() => {
    if (!open) return;
    setLines(parseStoredLogs(deployment?.logs));
  }, [open, deployment?.id, deployment?.logs]);

  React.useEffect(() => {
    if (!open || !deploymentId || !deployment?.projectId) return;
    const unsubscribe = subscribeDeploymentLogs(deployment.projectId, (event) => {
      if (event.deploymentId !== deploymentId) return;
      setLines((current) => [
        ...current.slice(-3000),
        {
          stream: event.stream,
          message: event.message,
          timestamp: event.timestamp,
        },
      ]);
    });
    return unsubscribe;
  }, [deployment?.projectId, deploymentId, open, subscribeDeploymentLogs]);

  React.useEffect(() => {
    if (open && deployment?.status === 'running' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines, open, deployment?.status]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 p-0">
        <DialogHeader className="pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Deployment log</DialogTitle>
            {deployment ? <DeploymentStatusBadge status={deployment.status} /> : null}
          </div>
          <DialogDescription>
            {deployment
              ? `${deployment.projectName ?? 'Project'} · ${deployment.trigger} deploy · ${relativeTime(
                  deployment.startedAt,
                )}${deployment.durationMs ? ` · ${(deployment.durationMs / 1000).toFixed(1)}s` : ''}`
              : 'Loading deployment…'}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-[240px] p-5">
          {query.isPending ? (
            <div className="flex items-center gap-2 py-8 text-[11.5px] text-subtle">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading deployment…
            </div>
          ) : query.isError ? (
            <div className="rounded-md border border-danger/25 bg-danger/[0.06] px-3 py-2.5 text-[11.5px] text-danger">
              Could not load this deployment.
            </div>
          ) : (
            <>
              {deployment?.error ? (
                <div className="mb-3 rounded-md border border-danger/25 bg-danger/[0.06] px-3 py-2.5 text-[11px] text-danger/90">
                  {deployment.error}
                </div>
              ) : null}
              <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-line bg-[#0a0c0f] px-3 py-2 font-mono text-[10px] text-subtle">
                <span className="inline-flex items-center gap-1 text-muted">
                  <GitCommitHorizontal className="h-3 w-3" />
                  {compactHash(deployment?.commitHash)}
                </span>
                <span className="min-w-0 truncate">{deployment?.commitMessage ?? 'No commit message'}</span>
                <span className="ml-auto">{deployment?.branch}</span>
              </div>
              <div
                ref={scrollRef}
                className="terminal-surface h-[380px] overflow-y-auto rounded-lg border border-line py-2"
              >
                {lines.length === 0 ? (
                  <div className="px-4 py-3 font-mono text-[10.5px] text-subtle">
                    No deployment output recorded.
                  </div>
                ) : (
                  lines.map((line, index) => (
                    <div
                      key={`${line.timestamp}-${index}`}
                      className={cn(
                        'grid grid-cols-[74px_46px_minmax(0,1fr)] gap-2 px-3 py-[2px] font-mono text-[10.5px] leading-[1.7]',
                        line.stream === 'stderr'
                          ? 'text-danger/90'
                          : line.stream === 'system'
                            ? 'text-info/70'
                            : 'text-[#c4c8ce]',
                      )}
                    >
                      <span className="text-subtle/70">
                        {new Date(line.timestamp).toLocaleTimeString([], {
                          hour12: false,
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                      <span className="uppercase text-subtle/60">{line.stream}</span>
                      <span className="whitespace-pre-wrap break-words">{line.message}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {deployment && onRedeploy ? (
            <Button
              onClick={() => {
                onOpenChange(false);
                onRedeploy(deployment);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Redeploy commit
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
