# Process-manager

**Every service. One manager.**

Process-manager is a self-hosted application and process manager for a single Linux machine. It combines a
Git-native deployment runner, a real process supervisor, live logs, and a dark dashboard — without
Docker and without creating a systemd unit for every application.

One user-level systemd service runs one daemon. That daemon clones, builds, starts, supervises,
stops, and restores all of your applications as managed child processes.

- **No Docker.**
- **No per-application systemd units.**
- **Real MySQL state, real Git operations, real processes, real logs.**
- **PID-reuse-safe supervision** using Linux `/proc` start times, process groups, and per-session
  identity markers.
- **Detached-process adoption** so a daemon restart can reclaim applications that are still running.
- **Loopback-first security** with a single bcrypt-hashed operator account, encrypted environment
  variables, and same-origin-only mutations.

---

## Architecture

```text
systemd --user: process-manager.service
│
└── Process-manager daemon (single Node.js process)
    ├── Fastify API
    ├── WebSocket hub
    ├── Git manager
    ├── Deployment manager
    ├── Process supervisor
    ├── Log manager + disk rotation
    ├── Resource monitor (/proc)
    └── MySQL (Drizzle ORM)
         │
         └── Detached application processes
             ├── Project A (PID, process group, session UUID)
             ├── Project B
             └── Project C
```

Applications write stdout/stderr directly to append-only files owned by the supervisor. The daemon
tails those files, redacts configured secrets, persists indexed lines to MySQL, and broadcasts live
lines over WebSocket. Logs therefore survive the daemon and remain available after adoption.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the recovery model, process identity checks, and
deployment pipeline.

---

## Features

### Dashboard

- Real project counts, running/stopped/crashed states, system CPU/RAM, system uptime, daemon
  status, per-project PID, CPU, memory, and last deployment.
- Live updates over one authenticated WebSocket.
- Quick start, stop, restart, deploy, logs, and settings actions.

### Projects

- Register a **Git repository** or an **existing local folder** with a runtime type, install, build,
  and start commands, environment variables, port, and restart policy.
- Git projects clone and pull into `PROCESS_MANAGER_PROJECTS_ROOT`. Local projects use any existing
  absolute directory on the server; deployments run install/build/start there without cloning,
  fetching, or pulling.
- Node.js, Python, Bun, and arbitrary custom runtimes via user-defined commands.
- Git projects refuse non-empty non-Git directories and origin mismatches.
- Commands are executed with `spawn()` argument arrays, never through a shell. Shell metacharacters
  are rejected.

### Deployments

- Clone if needed, fetch, checkout, fast-forward pull, install (optional), build, stop the old
  process, start the new one, and record the commit.
- Deployment logs stream over WebSocket and are stored with the deployment.
- Historical commits can be redeployed for rollback.
- A dirty working tree is never overwritten without explicitly enabling **Force checkout**.

### Process supervision

- Every application is launched detached in its own process group.
- Tracks PID, Linux process start-time tick, process-group ID, runtime session UUID, command,
  start/stop time, exit code, and exit signal.
- Graceful `SIGTERM`, configurable timeout, then `SIGKILL` — always after re-verifying identity.
- Duplicate instances prevented and lifecycle actions serialized.
- Configurable automatic restart (`always`, `on-failure`, `never`) with limits and delay.
- Detects unexpected exits, records crash state, and retries safely.
- Daemon startup either adopts verified running processes or starts desired-running projects.

### Logs

- Live terminal viewer with search, stdout/stderr/system filters, follow/pause, clear display,
  older-page loading, and download.
- Per-session disk files with copy-truncate rotation.
- MySQL log index with configurable retention.
- Environment values are redacted before logs hit disk, MySQL, or the browser.

### Security

- Binds to `127.0.0.1` by default.
- Single-administrator bcrypt login, random server-side sessions in MySQL, signed httpOnly cookies,
  `SameSite=Strict`.
- Mutating requests are rejected when the Origin host is not the API host.
- Environment variables are encrypted with AES-256-GCM and returned masked.
- Project file operations are restricted to the configured projects root.
- No manual command execution endpoint; only project-defined start/install/build commands run.

---

## Requirements

- Linux with systemd user services (Arch Linux instructions below).
- Node.js **20.19+** and npm.
- MySQL **8.0+** or MariaDB **10.11+**.
- Git.
- A non-root account. Process-manager is designed to run entirely as your user.

The dashboard is built with React 19, TypeScript, Tailwind CSS, shadcn-style Radix components,
Lucide icons, React Query, and Recharts. The server is Fastify, Drizzle ORM, mysql2, Zod, and ws.

---

## Install on Arch Linux

### 1. Install system packages

```bash
sudo pacman -Syu --needed nodejs npm git mariadb
sudo systemctl enable --now mariadb
sudo mariadb-secure-installation
```

### 2. Create the database

```bash
sudo mariadb
```

```sql
CREATE DATABASE process_manager CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'process_manager'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-strong-db-password';
GRANT ALL PRIVILEGES ON process_manager.* TO 'process_manager'@'127.0.0.1';
FLUSH PRIVILEGES;
EXIT;
```

### 3. Clone and build Process-manager

```bash
git clone <your-process-manager-repository> ~/process-manager
cd ~/process-manager
npm ci
npm run hash-password
openssl rand -base64 48   # PROCESS_MANAGER_SESSION_SECRET
openssl rand -hex 32      # PROCESS_MANAGER_ENCRYPTION_KEY
cp .env.example .env
${EDITOR:-nano} .env
```

`.env` is gitignored. `.env.example` is a tracked reference containing placeholders. Fill in the real values on the server. Use the following keys as the baseline:

```dotenv
NODE_ENV=production
PROCESS_MANAGER_DATABASE_URL=mysql://process_manager:replace-with-a-strong-db-password@127.0.0.1:3306/process_manager
PROCESS_MANAGER_ADMIN_USERNAME=admin
PROCESS_MANAGER_ADMIN_PASSWORD_HASH=$2b$12$...from-npm-run-hash-password...
PROCESS_MANAGER_SESSION_SECRET=...from-openssl...
PROCESS_MANAGER_ENCRYPTION_KEY=...from-openssl...
PROCESS_MANAGER_PROJECTS_ROOT=$HOME/Server
PROCESS_MANAGER_DATA_DIR=$HOME/.local/share/process-manager
PROCESS_MANAGER_SHUTDOWN_MODE=preserve
```

Build and apply migrations:

```bash
npm run build
npm run db:migrate
```

Migrations are also applied automatically on daemon startup when
`PROCESS_MANAGER_AUTO_MIGRATE=true` (the default).

> The first deploy installs dependencies with `npm install` if an install command is configured. Add
> any project-specific system packages (for example `python`, `bun`, or a compiler) yourself.

### 4. Install the user service

```bash
mkdir -p ~/.config/systemd/user
cp deploy/process-manager.service ~/.config/systemd/user/process-manager.service
systemctl --user daemon-reload
systemctl --user enable --now process-manager.service
loginctl enable-linger "$USER"
journalctl --user -u process-manager.service -f
```

Open **http://127.0.0.1:8787** and sign in with the configured admin account.

Verify:

```bash
systemctl --user status process-manager.service
curl -fsS http://127.0.0.1:8787/api/health
```

### 5. Remote access (optional)

Keep Process-manager bound to loopback and put an authenticated HTTPS reverse proxy in front of it. Example
with Caddy:

```caddyfile
process-manager.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

Then set:

```dotenv
PROCESS_MANAGER_COOKIE_SECURE=true
PROCESS_MANAGER_TRUST_PROXY=true
```

Only expose the dashboard over HTTPS. Process-manager's built-in login is a single operator account, not a
multi-user RBAC system.

---

## Everyday usage

### Register a project

1. Click **New project**.
2. Choose **Git repository** or **Local folder**.
   - Git: enter the repository URL, branch, and a directory inside
     `PROCESS_MANAGER_PROJECTS_ROOT`.
   - Local: enter the absolute path of an existing folder on the server.
3. Choose a runtime; commands are prefilled for Node/Python/Bun and can be overridden.
4. Add environment variables if needed.
5. Save, then click **Deploy**.

The source type is fixed after registration. A local project can point to any existing folder readable
by the daemon user, including an existing Git checkout. In local mode, Corral records Git metadata when
present but uses your external workflow for updates.

For **Git** projects, the first deploy clones the repository, pulls the configured branch, runs the
install command if enabled, runs the build command if configured, stops any old process, starts the
new one, and records the deployment.

For **Local folder** projects, Corral validates the existing directory and runs install/build before
restarting. It never fetches, pulls, checks out, or overwrites Git changes; update the folder through
your own workflow first.

### Deploy vs. restart

- **Deploy** pulls a new revision for Git projects, or validates the folder for local projects, then
  runs install/build before restarting.
- **Restart** restarts the current process without touching Git or dependencies.
- **Stop** sends SIGTERM, waits, escalates to SIGKILL, and persists `desired_state = stopped`.
- **Delete process** only stops the process; configuration, repository, logs, and deployments remain.
- **Delete project** removes Process-manager's management record. Deleting the installation directory is a
  separate, typed confirmation and is irreversible.

### Restart policies

Each project has `restartPolicy` (`always`, `on-failure`, `never`), `maxRestarts`, `restartDelayMs`,
and a graceful `stopTimeoutMs`. Auto-restart attempts reset after five minutes of stable uptime.
Global auto-restart can be disabled in **Settings**.

### Daemon restarts and recovery

Process-manager's default `PROCESS_MANAGER_SHUTDOWN_MODE=preserve` leaves applications running during a daemon
shutdown. On the next start Process-manager verifies each prior PID against its stored start time, process
group, project ID, session UUID, and environment markers. Verified processes are adopted without
downtime.

Set `PROCESS_MANAGER_SHUTDOWN_MODE=stop` to stop all managed applications on daemon shutdown; they are then
started again from their persisted desired state on next boot. Even in `stop` mode, crash recovery
uses the same adoption path if a previous daemon dies without cleaning up.

The unit file sets `KillMode=process`, which is required for detached children to survive a
`systemctl --user restart process-manager.service`. Do not change it to `control-group` if you want adoption.

### Updating Process-manager

```bash
cd ~/process-manager
git pull
npm ci
npm run build
systemctl --user restart process-manager.service
```

With `preserve` mode, running applications are re-adopted after the restart. Database migrations run
on boot.

---

## Environment reference

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | yes | `development` | Use `production` in deployment. |
| `PROCESS_MANAGER_HOST` | no | `127.0.0.1` | API bind address. |
| `PROCESS_MANAGER_PORT` | no | `8787` | API port. |
| `PROCESS_MANAGER_DATABASE_URL` | **yes** | — | MySQL/MariaDB URL. |
| `PROCESS_MANAGER_DATABASE_SSL` | no | `false` | Enable TLS verification to MySQL. |
| `PROCESS_MANAGER_ADMIN_USERNAME` | no | `admin` | Operator username. |
| `PROCESS_MANAGER_ADMIN_PASSWORD_HASH` | **yes** | — | bcrypt hash from `npm run hash-password`. |
| `PROCESS_MANAGER_SESSION_SECRET` | **yes** | — | ≥32 chars; signs session cookies. |
| `PROCESS_MANAGER_ENCRYPTION_KEY` | **yes** | — | 64 hex chars / 32-byte base64; encrypts env vars. |
| `PROCESS_MANAGER_PROJECTS_ROOT` | no | `$HOME/Server` | Git projects clone here. Local projects may use any existing absolute directory. |
| `PROCESS_MANAGER_DATA_DIR` | no | `$HOME/.local/share/process-manager` | Logs, temp files, runtime data. |
| `PROCESS_MANAGER_SESSION_TTL_HOURS` | no | `168` | Login session lifetime. |
| `PROCESS_MANAGER_COOKIE_SECURE` | no | `false` | Set true when served over HTTPS. |
| `PROCESS_MANAGER_SHUTDOWN_MODE` | no | `preserve` | `preserve` or `stop` applications on daemon stop. |
| `PROCESS_MANAGER_AUTO_MIGRATE` | no | `true` | Apply migrations at daemon startup. |
| `PROCESS_MANAGER_ALLOW_LOCAL_REPOS` | no | `false` | Permit local absolute Git paths (development). |
| `PROCESS_MANAGER_TRUST_PROXY` | no | `false` | Trust proxy headers behind a known reverse proxy. |
| `PROCESS_MANAGER_LOG_LEVEL` | no | `info` | pino level. |
| `PROCESS_MANAGER_GIT_TIMEOUT_MS` | no | `300000` | Git operation timeout. |
| `PROCESS_MANAGER_COMMAND_TIMEOUT_MS` | no | `1800000` | Install/build command timeout. |
| `PROCESS_MANAGER_DEFAULT_STOP_TIMEOUT_MS` | no | `10000` | New projects' SIGTERM grace period. |
| `PROCESS_MANAGER_LOG_RETENTION_DAYS` | no | `14` | Default log retention. |
| `PROCESS_MANAGER_LOG_MAX_FILE_BYTES` | no | `10485760` | Rotate active log after this size. |
| `PROCESS_MANAGER_LOG_MAX_FILES` | no | `5` | Rotated copies per stream. |
| `PROCESS_MANAGER_METRICS_RETENTION_HOURS` | no | `72` | Resource sample retention. |
| `PROCESS_MANAGER_WEB_DIST` | no | `apps/web/dist` | Optional built UI location. |

Operational log retention and auto-restart defaults can also be changed at runtime in **Settings**.

---

## Commands

```bash
npm run dev              # API and Vite dev server
npm run dev:server       # API only
npm run dev:web          # Vite only
npm run build            # build dashboard and server
npm start                # run the compiled daemon
npm run typecheck        # TypeScript both apps
npm test                 # server unit tests
npm run check            # typecheck + tests + production build
npm run db:generate      # generate a Drizzle migration after schema changes
npm run db:migrate       # apply migrations
npm run hash-password    # generate a bcrypt admin hash
```

The API is documented in [docs/API.md](docs/API.md).

---

## Project layout

```text
apps/server/src
├── config.ts                 environment + path policy
├── app.ts / index.ts         Fastify assembly, startup, graceful shutdown
├── db/                       Drizzle schema, client, migrations
├── modules/auth/             login, sessions, cookie auth
├── modules/projects/         project CRUD + DTOs
├── modules/git/              clone/fetch/checkout/status, no shell
├── modules/processes/        supervisor, sessions, PID identity
├── modules/deployments/      deployment pipeline
├── modules/logs/             disk tailer, rotation, MySQL index
├── modules/monitoring/       /proc metrics, overview
├── modules/realtime/         authenticated WebSocket hub
├── modules/settings/         runtime manager settings
└── lib/                      crypto, errors, async queue, process safety

apps/web/src
├── pages/                    overview, projects, detail tabs, deployments, logs, settings
├── components/               dashboard UI, shadcn-style primitives, log viewer, forms
├── hooks/                    auth, React Query, WebSocket subscriptions
└── styles/                   Tailwind v4 theme
```

---

## Reliability notes

- A stored PID is never trusted on its own. Before any signal Process-manager verifies the Linux process
  start-time tick, the process group leader, and both `PROCESS_MANAGER_PROJECT_ID` and `PROCESS_MANAGER_SESSION_ID`
  environment markers. Unverifiable processes are never signalled and are not automatically
  replaced while still alive.
- Lifecycle actions are serialized through a process-wide async queue, with nested calls allowed so
  deployments can stop and start a process atomically.
- Auto-restart has a maximum attempt count, delay, and stable-period reset.
- Log lines are capped, ANSI-stripped, and secret-redacted before leaving the daemon.
- Application secrets are never returned by the API; the editor submits the mask to preserve
  unchanged values.
- Installation directories must resolve inside `PROCESS_MANAGER_PROJECTS_ROOT`; symlink escapes and
  non-empty non-Git directories are rejected.

## Current limitations

- Single administrator account. There is no teams/RBAC layer.
- Linux `/proc`-based identity verification is required for adoption. On non-Linux development
  machines processes run normally but are intentionally not adopted after a daemon restart.
- Process metrics are Linux `/proc` based. On non-Linux development hosts they report zero.
- No built-in TLS termination; use a reverse proxy.
- Only commands split into argv are supported. Process-manager deliberately rejects `&&`, `;`, pipes,
  redirects, command substitution, and newlines. Put install/build/start work into separate commands
  or a script invoked without shell syntax.

## License

MIT.
