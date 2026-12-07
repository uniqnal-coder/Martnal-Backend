# Deploying MartNal API

One Docker host (e.g. a DigitalOcean droplet) runs Caddy (TLS) and the API. Supabase is Cloud.

1. Point a DNS record (e.g. `api.martnal.com`) at the server.
2. On the server, install Docker and create the env files once:
   ```bash
   mkdir -p /opt/martnal/backend/deploy/env
   # copy deploy/.env.example -> deploy/.env and deploy/env/api.env.example -> deploy/env/api.env, fill them in
   ```
3. From your machine, on the `production` branch:
   ```bash
   ./deploy/deploy.sh root@<server-ip>
   ```
   It rsyncs the code (never the env files), builds the image, restarts the stack and checks
   `/api/v1/health`.
4. Apply database changes with `pnpm exec supabase db push` (linked to the production project)
   **before** deploying code that needs them.

Logs: `docker compose -f /opt/martnal/backend/deploy/docker-compose.yml logs -f api`.
