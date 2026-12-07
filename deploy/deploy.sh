#!/usr/bin/env bash
# Ships the backend to the server and (re)builds the stack there.
#   ./deploy/deploy.sh root@<server-ip>
# Needs rsync + ssh here and Docker on the server (see deploy/README.md). Env files live only on
# the server and are never overwritten.
set -euo pipefail
HOST="${1:?usage: deploy.sh user@host}"
BACKEND="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE=/opt/martnal
EXCLUDES=(--exclude node_modules --exclude dist --exclude .turbo --exclude coverage --exclude .git
  --exclude '.env' --exclude '.env.local' --exclude 'deploy/env/*.env' --exclude 'deploy/.env' --exclude 'deploy/backups')

retry() { local n=0; until "$@"; do n=$((n + 1)); [ "$n" -ge 4 ] && return 1; echo "(retrying: $1 …)"; sleep 15; done; }
retry ssh -n -o ConnectTimeout=20 "$HOST" "mkdir -p $REMOTE/backend"
retry rsync -az --delete --timeout=60 "${EXCLUDES[@]}" "$BACKEND/" "$HOST:$REMOTE/backend/"
ssh -n "$HOST" "cd $REMOTE/backend/deploy && test -f .env && test -f env/api.env" || {
  echo 'Create deploy/.env and deploy/env/api.env on the server first (copy the .example files).'
  exit 1
}
# Build and start; Caddy waits for the API.
ssh -n "$HOST" "cd $REMOTE/backend/deploy && docker compose build --pull && docker compose up -d --remove-orphans && docker image prune -f >/dev/null && docker compose ps"
# Smoke test from the server itself.
ssh -n "$HOST" "for i in 1 2 3 4 5 6; do docker compose -f $REMOTE/backend/deploy/docker-compose.yml exec -T api node -e \"fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\" && echo 'API healthy' && exit 0; sleep 10; done; echo 'API not healthy yet: docker compose logs api'; exit 1"
