# MartNal — Backend

Backend of **MartNal**, the car spare parts store (Erbil, Iraq): the REST API used by the
Flutter app ([Martnal-App](https://github.com/uniqnal-coder/Martnal-App)) and the admin
dashboard ([Martnal-AdminDashboard](https://github.com/uniqnal-coder/Martnal-AdminDashboard)).
Same stack and standards as the other Nal backends (Mindnal, Booknal).

```
Martnal-Backend/              Turborepo + pnpm
├── apps/api/                 NestJS REST API (http://localhost:4000/api/v1, Swagger at /api/docs)
├── packages/shared/          Roles, order statuses, catalog enums, error codes, money helpers
├── supabase/
│   ├── migrations/           Schema, row-level security, triggers, order + report functions
│   ├── seed.sql              Development catalog (the products from the designs)
│   └── tests/db.test.mjs     Migrations, RLS and order functions on an in-memory Postgres
├── openapi/martnal-api.json  Generated API contract
├── docs/API.md               The contract in plain words (shapes + every route)
├── docs/ARCHITECTURE.md      Clean architecture rules — read before adding a module
├── Dockerfile                Production image (target: api)
└── deploy/                   Server stack (Caddy + API), deploy script
```

## Requirements

- Node 24, pnpm (`brew install pnpm`)
- **Supabase** — a Supabase Cloud project, or the local stack (`pnpm exec supabase start`, needs
  Docker Desktop). Optional to start the API: without it `/health` reports the database as
  `not_configured` and data routes answer `503`.

## Setup

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
```

### Database

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref <your-project-ref>
pnpm exec supabase db push            # applies supabase/migrations (not the seed)
```

For a development project, load the sample catalog with the SQL editor (paste `supabase/seed.sql`)
or locally with `pnpm exec supabase db reset`.

Copy `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (and `SUPABASE_JWT_SECRET` for legacy-key
projects) into `apps/api/.env`. In Supabase → Authentication → URL configuration add the app's
redirect `com.nal.martnal://login-callback` and the dashboard URL. Make your account a super admin:

```sql
update public.profiles set role = 'super_admin'
where id = (select id from auth.users where email = 'you@example.com');
```

### Run

```bash
pnpm dev            # builds shared, then runs the API in watch mode
```

| Check                              | Command                                                           |
| ---------------------------------- | ----------------------------------------------------------------- |
| API + database                     | `curl localhost:4000/api/v1/health`                               |
| Home feed                          | `curl localhost:4000/api/v1/catalog/home`                         |
| My profile (Supabase access token) | `curl -H "Authorization: Bearer $TOKEN" localhost:4000/api/v1/me` |
| Swagger                            | http://localhost:4000/api/docs                                    |

## Quality

```bash
pnpm lint && pnpm typecheck && pnpm test   # all workspaces (unit + e2e on in-memory repositories)
pnpm test:db                               # migrations + RLS + order functions on PGlite
pnpm openapi                               # regenerate openapi/martnal-api.json
```

CI (`.github/workflows/ci.yml`) runs all of the above on `development`, `production` and pull
requests, fails if the OpenAPI file is stale, and builds the Docker image.

## Branches

- `development` — day-to-day work; pull requests target it.
- `production` — what runs on the server. Merge `development` into it to release.

## Security

- Every route needs a Supabase access token unless marked public; `/admin/**` needs staff or
  higher (roles: customer < staff < admin < super_admin). Suspended accounts can read only.
- The service-role key lives only on the server. The database enforces row-level security as a
  second line of defence; order and report functions are callable by the service role only.
- Validation on every body and query (unknown fields rejected), helmet headers, CORS allow-list,
  per-user rate limits, uploads checked by their bytes and re-encoded (metadata stripped).
- Errors never leak SQL: `{ code, message, details?, requestId }`.

## Deploying

See `deploy/README.md`.
