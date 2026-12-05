import * as React from 'react';
import { Eye, GitCommitHorizontal, RotateCcw, Rocket } from 'lucide-react';
import type { DeploymentDto, ProjectDto } from '@process-manager/shared';
import { DeployDialog } from '@/components/projects/deploy-dialog';
import { DeploymentLogDialog } from '@/components/deployments/deployment-log-dialog';
import { DeploymentStatusBadge } from '@/components/deployments/deployment-status';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useProjectDeployments } from '@/hooks/use-queries';
import { compactHash, relativeTime } from '@/lib/utils';

export function ProjectDeploymentsTab({ project }: { project: ProjectDto }) {
  const deployments = useProjectDeployments(project.id);
  const [selectedDeployment, setSelectedDeployment] = React.useState<string | null>(null);
  const [redeployCommit, setRedeployCommit] = React.useState<string | null>(null);
  const [deployOpen, setDeployOpen] = React.useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-medium text-ink">Deployment history</h2>
          <p className="mt-1 text-[11px] text-subtle">
            Every deploy is tied to a commit. Re-deploy an earlier commit to roll back.
          </p>
        </div>
        <Button size="sm" onClick={() => setDeployOpen(true)}>
          <Rocket className="h-3.5 w-3.5" />
          Deploy latest
        </Button>
      </div>
      <DeployDialog
        project={project}
        open={deployOpen}
        onOpenChange={setDeployOpen}
      />
      <DeployDialog
        project={project}
        open={redeployCommit !== null}
        onOpenChange={(open) => {
          if (!open) setRedeployCommit(null);
        }}
        commitHash={redeployCommit ?? undefined}
      />

      <div className="overflow-hidden rounded-lg border border-line bg-panel/50">
        {deployments.isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : deployments.data?.length === 0 ? (
          <EmptyState
            icon={Rocket}
            title="No deployments yet"
            description="Deploy this project to clone the repository, run the build, and start the process."
            action={
              <Button size="sm" onClick={() => setDeployOpen(true)}>
                <Rocket className="h-3.5 w-3.5" />
                Deploy now
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b border-line text-[9.5px] uppercase tracking-[0.07em] text-subtle">
                  <th className="px-4 py-2.5 font-medium">Commit</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Trigger</th>
                  <th className="px-3 py-2.5 font-medium">Started</th>
                  <th className="px-3 py-2.5 font-medium">Duration</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {deployments.data?.map((deployment: DeploymentDto) => (
                  <tr key={deployment.id} className="border-b border-line/50 last:border-b-0">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2">
                        <GitCommitHorizontal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-subtle/60" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] text-muted">
                              {compactHash(deployment.commitHash)}
                            </span>
                            <span className="font-mono text-[9px] text-subtle">{deployment.branch}</span>
                          </div>
                          <div className="mt-0.5 max-w-[360px] truncate text-[10.5px] text-subtle">
                            {deployment.commitMessage ?? 'No commit message'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <DeploymentStatusBadge status={deployment.status} />
                    </td>
                    <td className="px-3 py-3 text-[10px] capitalize text-subtle">{deployment.trigger}</td>
                    <td className="px-3 py-3 font-mono text-[9.5px] text-subtle">
                      {relativeTime(deployment.startedAt)}
                    </td>
                    <td className="px-3 py-3 font-mono text-[9.5px] text-subtle">
                      {deployment.durationMs !== null
                        ? `${(deployment.durationMs / 1000).toFixed(1)}s`
                        : '—'}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedDeployment(deployment.id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Logs
                        </Button>
                        {project.sourceType === 'git' && deployment.commitHash ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setRedeployCommit(deployment.commitHash)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Redeploy
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DeploymentLogDialog
        deploymentId={selectedDeployment}
        open={selectedDeployment !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedDeployment(null);
        }}
        onRedeploy={
          project.sourceType === 'git'
            ? (deployment) => {
                if (deployment.commitHash) setRedeployCommit(deployment.commitHash);
              }
            : undefined
        }
      />
    </div>
  );
}
