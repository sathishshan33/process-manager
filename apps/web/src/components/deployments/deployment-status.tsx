import type { DeploymentStatus } from '@process-manager/shared';
import { cn } from '@/lib/utils';

const META: Record<DeploymentStatus, { label: string; className: string; dot: string }> = {
  queued: {
    label: 'Queued',
    className: 'border-line-strong bg-white/[0.03] text-subtle',
    dot: 'bg-subtle',
  },
  running: {
    label: 'Deploying',
    className: 'border-warning/25 bg-warning/[0.08] text-warning',
    dot: 'bg-warning animate-pulse',
  },
  success: {
    label: 'Success',
    className: 'border-success/25 bg-success/[0.08] text-success',
    dot: 'bg-success',
  },
  failed: {
    label: 'Failed',
    className: 'border-danger/25 bg-danger/[0.08] text-danger',
    dot: 'bg-danger',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'border-line-strong bg-white/[0.03] text-subtle',
    dot: 'bg-subtle',
  },
};

export function DeploymentStatusBadge({
  status,
  className,
}: {
  status: DeploymentStatus;
  className?: string;
}) {
  const meta = META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[10px] font-medium leading-4',
        meta.className,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  );
}
