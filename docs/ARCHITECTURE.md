# Architecture

## Layers

Every API module is split into four layers. Dependencies only point inward:

```
presentation ──► application ──► domain ◄── infrastructure
```

| Layer              | Contains                                                                   | May import                            |
| ------------------ | -------------------------------------------------------------------------- | ------------------------------------- |
| `domain/`          | Entities, value objects, rules, **ports** (interfaces + injection symbols) | `@martnal/shared`, `core/domain` only |
| `application/`     | Use cases - one class per action (`CartUseCases.setQuantity`)              | `domain`, `@martnal/shared`           |
| `infrastructure/`  | Adapters that implement ports: Supabase repositories and storage           | anything                              |
| `presentation/`    | Controllers, request DTOs, guards, decorators                              | `application`, `domain`               |
| `<name>.module.ts` | Wiring: binds ports to adapters with `useFactory`                          | everything in the module              |

Rules:

- `domain/` and `application/` are **plain TypeScript**: no `@nestjs/*`, no Supabase, no
  decorators. Use cases receive their ports in the constructor and are created by the module's
  `useFactory`, so they are unit-tested with in-memory fakes.
- Errors are `DomainError(code, message)` (`src/core/domain`). `ApiErrorFilter` turns them into
  `{ code, message, details? }` with the right HTTP status. Never throw `HttpException` below
  `presentation/`.
- Request bodies are validated twice: `class-validator` DTOs in `presentation/` (shape), and
  the use case for business rules.
- The database enforces access with row-level security as a second line of defence; the API
  uses the service-role client but always filters by the signed-in user.

## Module layout

```
apps/api/src/
  main.ts                    starts the HTTP server + Swagger
  app.module.ts              global config, throttling, feature modules
  bootstrap/                 configureApp() shared by main, tests and the OpenAPI export
  config/env.ts              zod-validated environment
  core/                      DomainError, ApiErrorFilter
  infrastructure/            cross-module adapters (Supabase client)
  modules/<feature>/         domain · application · infrastructure · presentation
packages/shared/             roles, order statuses, catalog enums, error codes, money helpers
supabase/migrations/         schema, RLS, triggers (tested by supabase/tests/rls.test.mjs)
openapi/martnal-api.json     generated contract for the Flutter app and the dashboard
```

## Auth

The app signs in with Supabase Auth and sends `Authorization: Bearer <access token>`.
`JwtAuthGuard` (global) verifies it - JWKS for ES256/RS256 projects, `SUPABASE_JWT_SECRET` for
legacy HS256 - then `AuthenticateUseCase` loads the role from `profiles`. Routes are private by
default; `@Public()` opens one, `@MinRole('admin')` restricts one.

## Modules

| Module          | Routes                                                                                                          | Notes                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `health`        | `/health`, `/metrics`                                                                                           | Database check; Prometheus metrics behind `METRICS_TOKEN`                                               |
| `auth`          | –                                                                                                               | Global guards: JWT (Supabase), suspension, `@MinRole`                                                   |
| `catalog`       | `/catalog/home`, `/categories`, `/products`, `/settings/store`, `/admin/{products,categories,banners,settings}` | Pictures go through the `ImageStore` port (sharp → WebP → Supabase Storage)                             |
| `reviews`       | `/products/:id/reviews`, `/admin/reviews`                                                                       | Only buyers of a delivered order may review                                                             |
| `account`       | `/me`, `/me/addresses`, `/me/wishlist`                                                                          | Account deletion keeps orders (anonymised)                                                              |
| `cart`          | `/me/cart`                                                                                                      | Priced live; totals match `place_order` exactly                                                         |
| `orders`        | `/me/orders`, `/admin/orders`                                                                                   | `place_order` / `set_order_status` SQL functions keep stock, prices and the timeline in one transaction |
| `notifications` | `/me/notifications`, `/admin/notifications`                                                                     | `Notifier` port used by orders (best effort)                                                            |
| `admin`         | `/admin/dashboard`, `/admin/customers`                                                                          | `admin_dashboard()` SQL function, `admin_customers` view                                                |

## Money and stock

- Prices are `numeric(12,2)` in the database and plain numbers in JSON; sums are rounded to
  cents with `roundMoney` (`@martnal/shared`).
- An order snapshots product name, SKU, picture, unit price and the delivery address, so later
  catalog edits never change past orders.
- Stock is taken when the order is placed and returned when it is cancelled. Products are locked
  in id order inside `place_order`, so two checkouts of the last item cannot both succeed.
