import * as React from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ScrollText,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { UptimeCheckDto, UptimeNetworkState } from '@server-manager/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useUptimeHistory, type UptimeRange } from '@/hooks/use-uptime';
import { cn } from '@/lib/utils';

const NETWORK_META: Record<
  UptimeNetworkState,
  { label: string; className: string; icon: typeof Wifi }
> = {
  ok: { label: 'OK', className: 'text-success', icon: Wifi },
  down: { label: 'Down', className: 'text-danger', icon: WifiOff },
  unknown: { label: 'Unknown', className: 'text-warning', icon: AlertTriangle },
};

function NetworkBadge({ state }: { state: UptimeNetworkState }) {
  const meta = NETWORK_META[state];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] border border-current/20 bg-current/5 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em]',
        meta.className,
      )}
    >
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

function HistoryCard({ check }: { check: UptimeCheckDto }) {
  return (
    <div className="border-b border-line/50 px-4 py-3 last:border-0">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-muted">
          {new Date(check.checkedAt).toLocaleString()}
        </span>
        <NetworkBadge state={check.network} />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[9px] text-subtle">
        <span>interval {check.intervalSeconds}s</span>
        <span>latency {check.responseTimeMs === null ? '-' : `${check.responseTimeMs}ms`}</span>
      </div>
      {check.error ? (
        <div className="mt-1 truncate font-mono text-[9px] text-danger/80">{check.error}</div>
      ) : null}
    </div>
  );
}

export function UptimeHistoryDialog({
  open,
  onOpenChange,
  range,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  range: UptimeRange;
}) {
  const [page, setPage] = React.useState(1);
  const history = useUptimeHistory(range, page, open);

  React.useEffect(() => {
    if (open) setPage(1);
  }, [open]);

  const totalPages = history.data?.totalPages ?? 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl gap-0 p-0">
        <DialogHeader className="pr-12">
          <DialogTitle className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-subtle" />
            Monitoring history
          </DialogTitle>
          <DialogDescription>
            Raw uptime checks from the last 365 days, loaded only while this dialog is open. Older
            records are archived nightly.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-[260px]">
          {!open ? null : history.isPending ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 7 }).map((_, index) => (
                <Skeleton key={index} className="h-10" />
              ))}
            </div>
          ) : history.isError ? (
            <div className="px-5 py-10 text-center text-[11px] text-danger">
              Could not load monitoring history.
            </div>
          ) : history.data?.checks.length ? (
            <>
              <div className="divide-y divide-line/50 md:hidden">
                {history.data.checks.map((check) => (
                  <HistoryCard key={check.id} check={check} />
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[700px] text-left">
                  <thead>
                    <tr className="border-b border-line text-[9px] uppercase tracking-[0.07em] text-subtle">
                      <th className="px-5 py-2.5 font-medium">Checked at</th>
                      <th className="px-3 py-2.5 font-medium">Network</th>
                      <th className="px-3 py-2.5 font-medium">Latency</th>
                      <th className="px-3 py-2.5 font-medium">Interval</th>
                      <th className="px-5 py-2.5 font-medium">Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.data.checks.map((check) => (
                      <tr key={check.id} className="border-b border-line/50 last:border-b-0">
                        <td className="px-5 py-2.5 font-mono text-[9.5px] text-subtle">
                          {new Date(check.checkedAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5">
                          <NetworkBadge state={check.network} />
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[9.5px] text-muted">
                          {check.responseTimeMs === null ? '-' : `${check.responseTimeMs} ms`}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[9.5px] text-subtle">
                          {check.intervalSeconds}s
                        </td>
                        <td className="max-w-[360px] px-5 py-2.5">
                          <div className="truncate font-mono text-[9px] text-subtle">
                            {check.error ?? '-'}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="px-5 py-14 text-center text-[11px] text-subtle">
              No checks recorded in this range.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 px-5 py-3">
          <span className="font-mono text-[9px] text-subtle">
            {history.data?.total ?? 0} checks in range
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || history.isFetching}
              aria-label="Previous uptime history page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono text-[9px] text-subtle">
              {page} / {totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages || history.isFetching}
              aria-label="Next uptime history page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
