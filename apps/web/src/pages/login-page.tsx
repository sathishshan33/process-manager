import * as React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  GitBranch,
  KeyRound,
  Radio,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api';

export function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = React.useState('admin');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  if (!isLoading && user) return <Navigate to="/" replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (loginError) {
      setError(
        loginError instanceof ApiError ? loginError.message : 'Unable to sign in. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas">
      <div className="pointer-events-none absolute inset-0 app-grid-bg" />
      <div className="pointer-events-none absolute -left-40 -top-40 h-[460px] w-[460px] rounded-full bg-accent/[0.035] blur-3xl" />

      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col justify-between px-6 py-7 sm:px-10 lg:py-10">
          <Brand />

          <div className="max-w-lg py-14 lg:py-0">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.02] px-3 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
              <span className="h-1 w-1 rounded-full bg-success" />
              Single daemon · zero Docker
            </div>
            <h1 className="text-[38px] font-semibold leading-[1.05] tracking-[-0.045em] text-ink sm:text-[50px]">
              Every service.
              <br />
              <span className="text-muted">One process-manager.</span>
            </h1>
            <p className="mt-5 max-w-md text-[13px] leading-6 text-subtle">
              Clone, build, deploy and supervise every Git-based application on your box from one
              quiet, private dashboard. No per-app systemd units. No containers.
            </p>

            <div className="mt-9 grid max-w-md gap-3">
              {[
                {
                  icon: GitBranch,
                  title: 'Git-native deploys',
                  copy: 'Pull, build, restart, record. Roll back to any commit.',
                },
                {
                  icon: Terminal,
                  title: 'Real process supervision',
                  copy: 'PIDs, start times and sessions are verified before every signal.',
                },
                {
                  icon: Radio,
                  title: 'Live by default',
                  copy: 'CPU, memory, output and deployment progress over WebSocket.',
                },
              ].map((feature) => (
                <div key={feature.title} className="flex gap-3">
                  <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-panel text-subtle">
                    <feature.icon className="h-3.5 w-3.5" strokeWidth={1.7} />
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-muted">{feature.title}</div>
                    <div className="mt-0.5 text-[10.5px] leading-5 text-subtle/80">{feature.copy}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-5 font-mono text-[9px] uppercase tracking-[0.1em] text-subtle/60">
            <span className="flex items-center gap-1.5">
              <Boxes className="h-3 w-3" /> self-hosted
            </span>
            <span>localhost by default</span>
            <span>v0.1.0</span>
          </div>
        </div>

        <div className="flex items-center justify-center border-t border-line/70 px-6 py-10 lg:border-l lg:border-t-0 sm:px-10">
          <div className="w-full max-w-[340px]">
            <div className="mb-7">
              <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-line bg-elevated">
                <KeyRound className="h-4 w-4 text-accent" />
              </div>
              <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-ink">
                Operator sign in
              </h2>
              <p className="mt-1.5 text-[11.5px] leading-5 text-subtle">
                One administrator account. The session is stored in MySQL and protected by an
                httpOnly cookie.
              </p>
            </div>

            <form onSubmit={(event) => void submit(event)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  className="h-10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  autoFocus
                  className="h-10"
                  placeholder="••••••••••••"
                />
              </div>

              {error ? (
                <div className="rounded-md border border-danger/25 bg-danger/[0.06] px-3 py-2 text-[11px] text-danger/90">
                  {error}
                </div>
              ) : null}

              <Button type="submit" className="h-10 w-full" disabled={submitting || !password}>
                {submitting ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border border-current border-t-transparent" />
                ) : null}
                Sign in
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </form>

            <div className="mt-6 flex items-start gap-2 rounded-md border border-line/70 bg-white/[0.015] px-3 py-2.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-subtle" />
              <p className="text-[10px] leading-4 text-subtle">
                Bound to localhost. For remote access, put Process-manager behind an authenticated HTTPS
                reverse proxy and set <span className="font-mono">PROCESS_MANAGER_COOKIE_SECURE=true</span>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
