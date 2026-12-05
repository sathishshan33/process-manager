import type { ProjectStatus } from '@process-manager/shared';
import { cn, STATUS_META } from '@/lib/utils';

export function StatusBadge({
  status,
  showLabel = true,
  className,
}: {
  status: ProjectStatus;
  showLabel?: boolean;
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[10.5px] font-medium leading-4',
        meta.bg,
        meta.border,
        meta.text,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
      {showLabel ? meta.label : null}
    </span>
  );
}

export function StatusDot({ status, className }: { status: ProjectStatus; className?: string }) {
  const meta = STATUS_META[status];
  return <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dot, className)} />;
}
