#!/usr/bin/env bash
#
# Update Server-manager from origin/main on this machine.
#
#   ./install.sh
#
# The local .env is backed up outside the repository and restored afterwards,
# the working tree is reset to origin/main (local tracked changes are
# discarded), dependencies and build output are regenerated, and the daemon is
# restarted. The installed systemd unit is only replaced when you confirm it.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_ROOT"

ENV_FILE="$REPO_ROOT/.env"
ENV_BACKUP="$HOME/server-manager.env.backup"
UNIT_SOURCE="$REPO_ROOT/deploy/server-manager.service"
UNIT_TARGET="$HOME/.config/systemd/user/server-manager.service"
SERVICE="server-manager.service"

info() { printf '\n==> %s\n' "$*"; }

if [[ ! -f "$ENV_FILE" ]]; then
  echo "error: $ENV_FILE not found. Copy .env.example to .env and fill it in first." >&2
  exit 1
fi

info "Backing up .env to $ENV_BACKUP"
cp "$ENV_FILE" "$ENV_BACKUP"
chmod 600 "$ENV_BACKUP"

info "Fetching origin"
git fetch origin

info "Resetting the working tree to origin/main"
git reset --hard origin/main

info "Restoring .env"
cp "$ENV_BACKUP" "$ENV_FILE"
chmod 600 "$ENV_FILE"

info "Installing dependencies"
npm ci

info "Building dashboard and daemon"
npm run build

info "Systemd unit"
read -r -p "Update ~/.config/systemd/user/$SERVICE from deploy/? [y/N] " reply || reply=""
case "$reply" in
  [yY] | [yY][eE][sS])
    mkdir -p "$(dirname "$UNIT_TARGET")"
    cp "$UNIT_SOURCE" "$UNIT_TARGET"
    systemctl --user daemon-reload
    echo "Unit updated."
    ;;
  *)
    echo "Keeping the installed unit."
    ;;
esac

info "Restarting $SERVICE"
systemctl --user restart "$SERVICE"

# Reached only when every previous step succeeded; on any failure the script
# exits earlier (set -e) and the backup is kept.
info "Removing .env backup"
rm -f "$ENV_BACKUP"

info "Done."
echo "Check the daemon with: systemctl --user status $SERVICE"
