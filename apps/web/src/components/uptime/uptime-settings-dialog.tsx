import * as React from 'react';
import type { UptimeSettingsDto } from '@server-manager/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useUpdateUptimeSettings } from '@/hooks/use-uptime';

interface FormState {
  enabled: boolean;
  intervalSeconds: number;
  endpoint: string;
  timeoutMs: number;
}

function toForm(settings: UptimeSettingsDto): FormState {
  return {
    enabled: settings.enabled,
    intervalSeconds: settings.intervalSeconds,
    endpoint: settings.endpoint,
    timeoutMs: settings.timeoutMs,
  };
}

export function UptimeSettingsDialog({
  settings,
  open,
  onOpenChange,
}: {
  settings: UptimeSettingsDto | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useUpdateUptimeSettings();
  const [form, setForm] = React.useState<FormState | null>(settings ? toForm(settings) : null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && settings) {
      setForm(toForm(settings));
      setError(null);
    }
  }, [open, settings]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const save = async () => {
    if (!form) return;
    setError(null);
    if (form.endpoint.trim()) {
      try {
        const url = new URL(form.endpoint.trim());
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          setError('Endpoint must be an http(s) URL.');
          return;
        }
      } catch {
        setError('Enter a valid http(s) endpoint URL.');
        return;
      }
    }
    if (form.intervalSeconds < 30) {
      setError('Interval must be at least 30 seconds.');
      return;
    }
    try {
      await mutation.mutateAsync({
        enabled: form.enabled,
        intervalSeconds: form.intervalSeconds,
        endpoint: form.endpoint.trim(),
        timeoutMs: form.timeoutMs,
      });
      onOpenChange(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save settings.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <DialogHeader className="pr-12">
          <DialogTitle>Uptime monitor settings</DialogTitle>
          <DialogDescription>
            Every check stores the interval that was active, so changing it later does not rewrite
            the meaning of historical checks.
          </DialogDescription>
        </DialogHeader>

        {form ? (
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-4 rounded-md border border-line px-3.5 py-3">
              <div>
                <Label className="normal-case tracking-normal text-[12px] text-ink">
                  Monitoring enabled
                </Label>
                <p className="mt-0.5 text-[10.5px] text-subtle">
                  Records server uptime and network reachability in the background.
                </p>
              </div>
              <Switch
                checked={form.enabled}
                onCheckedChange={(checked) => set('enabled', checked)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="uptime-endpoint" hint="must return OK">
                Ping endpoint
              </Label>
              <Input
                id="uptime-endpoint"
                value={form.endpoint}
                onChange={(event) => set('endpoint', event.target.value)}
                placeholder="https://your-domain.example/api/ping"
                spellCheck={false}
                className="font-mono text-[12px]"
              />
              <p className="text-[9.5px] leading-4 text-subtle">
                Use a public HTTPS URL that routes back to this manager. The local endpoint is
                <span className="font-mono text-muted"> /api/ping</span> and returns exactly OK.
                Leave empty to record server uptime with network marked unknown.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="uptime-interval" hint="minimum 30">
                  Check interval (seconds)
                </Label>
                <Input
                  id="uptime-interval"
                  type="number"
                  min={30}
                  max={86_400}
                  step={30}
                  value={form.intervalSeconds}
                  onChange={(event) => set('intervalSeconds', Number(event.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="uptime-timeout" hint="1000-60000">
                  Timeout (ms)
                </Label>
                <Input
                  id="uptime-timeout"
                  type="number"
                  min={1_000}
                  max={60_000}
                  step={500}
                  value={form.timeoutMs}
                  onChange={(event) => set('timeoutMs', Number(event.target.value))}
                />
              </div>
            </div>

            <div className="rounded-md border border-line/70 bg-white/[0.015] px-3 py-2.5 text-[10px] leading-5 text-subtle">
              Interval changes take effect for new checks. Existing checks keep their original
              interval and are weighted correctly in uptime percentages and gap detection.
            </div>

            {error ? (
              <div className="rounded-md border border-danger/25 bg-danger/[0.06] px-3 py-2 text-[11px] text-danger">
                {error}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="p-5 text-[11px] text-subtle">Loading settings...</div>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!form || mutation.isPending}>
            {mutation.isPending ? (
              <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
            ) : null}
            Save settings
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
