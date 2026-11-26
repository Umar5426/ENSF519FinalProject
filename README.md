# Northline Supply Co.

A full-stack outdoor equipment store for the ENSF 519 DevOps final project. The app supports customer data entry, validation, persistent records, and create/read/update/delete operations. It uses **Next.js + TypeScript** for the frontend and **Python + FastAPI** for all commerce logic.

## Run locally

Requires Node.js 22+ and Python 3.12+.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm ci
npm run dev
```

Open http://localhost:3000. The development command starts Next.js and FastAPI together. Local SQLite is initialized automatically at `data/northline.sqlite3`, including 16 products and a `TRAIL10` discount code. No cloud account is needed locally.

Create an administrator using a private interactive prompt:

```sh
npm run db:admin
```

Sign in with that account and visit `/admin`. There are no hard-coded admin passwords, public role-escalation endpoints, or credentials in the repository.

## What the application does

| Area             | Working interactions                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog          | Database-driven products; category, keyword, sale, price, and sorting controls; pagination; stock availability; size selection                    |
| Accounts         | Validated registration and sign-in, password hashing, expiring HTTP-only cookie sessions, sign-out                                                |
| Bag              | Add items, change quantities, remove lines; guest bag merges into the signed-in database cart                                                     |
| Saved gear       | Save and remove favourite products, retained in the database                                                                                      |
| Checkout         | Address and postal-code validation, discount validation, shipping choice, server-calculated totals, persistent demo orders                        |
| Orders           | Owner-only order history, saved item prices and address, fulfilment timeline, cancellation with stock restoration                                 |
| Reviews          | Create, edit, and delete your review; aggregate product ratings; verified-order labels based on actual saved orders                               |
| Store management | Admin-only product creation/editing, stock and price changes, archiving/restoration, order fulfilment, revenue and inventory dashboard, audit log |

The payment step is deliberately simulated. It never requests card numbers, collects money, or ships physical goods. The flat 5% demo tax is illustrative. The product catalog, product stories, and store brand are demonstration content.

## Architecture

```mermaid
flowchart TD
  Visitor[Browser] --> Web[Next.js storefront]
  Visitor --> API[Python FastAPI]
  Web -. same-origin API requests .-> API
  API --> Database[(SQLite-compatible database)]
  Database --> Local[Local SQLite volume]
  Database --> Cloud[Cloudflare D1 or Turso]
  Git[GitHub push] --> Tests[API tests and Next.js build]
  Tests --> Deployment[Vercel deployment]
```

The browser calls `/api/v1/*`. During local development, Next.js proxies those routes to FastAPI on port 8000. On Vercel, `vercel.json` sends them to `api/index.py`, which exports the same Python ASGI application. Both runtimes are deployed from one repository. Secrets stay in the Python runtime, never in `NEXT_PUBLIC_*` variables.

Prices use integer cents. Checkout stores an immutable item and address snapshot. One SQL insertion runs validation and inventory/coupon/order-item triggers in the same transaction. A failed stock check rolls back the whole order. Idempotency keys prevent duplicate checkout requests from creating duplicate orders. Cancellation restores inventory once, and the fulfilment state machine prevents reopening cancelled orders.

## Free hosted database

The recommended hosted database is **Cloudflare D1**, a managed SQLite-compatible service with a free tier. A Turso database is also supported through the same SQL interface. Production requires a remote database: the application refuses to use temporary Vercel filesystem storage.

For D1, create a database in your Cloudflare account, then configure these **server-side** Vercel environment variables:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_D1_DATABASE_ID
CLOUDFLARE_API_TOKEN
```

The token needs D1 read/write access for the selected account. Use a dedicated token, and do not put it in a browser form, public repository, or frontend environment variable. The Python adapter uses the Cloudflare D1 HTTP API. Schema and seed records initialize on the first database connection. Future connections preserve existing products, stock, users, and orders.

Alternatively set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. If both providers are configured, D1 takes priority. See [.env.example](.env.example). To provision the admin against the hosted database, configure the same private variables locally and run `npm run db:admin`.

Official references: [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 HTTP API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/), [Turso SQL over HTTP](https://docs.turso.tech/sdk/http/reference), [Vercel Python runtime](https://vercel.com/docs/functions/runtimes/python).

## Deploy to Vercel

1. Import this GitHub repository into Vercel using the Next.js framework preset and the repository root directory.
2. Add one of the hosted database configurations above to Production and Preview. Use a separate preview database when testing changes that mutate data.
3. Deploy. Check `/api/health`, `/api/docs`, and a complete registration-to-order flow.
4. Create the hosted administrator through the management command.

Deployment requires access to your Vercel account and a provisioned cloud database. A successful local build alone does not mean a live deployment exists.

## CI/CD and containers

Every push to `main` and pull request runs the real API integration tests and a TypeScript check/production Next.js build in GitHub Actions. These checks do not require cloud secrets.

For a test-gated deployment through GitHub Actions, configure repository variables `VERCEL_DEPLOY_ENABLED=true`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, and the repository secret `VERCEL_TOKEN`. The production deployment job depends on both verification jobs and runs an API health smoke test. Until these values are configured, that deployment job is skipped. If Vercel's independent automatic Git deployments are enabled, they are separate from this test-gated job; disable automatic production Git deployments to make this workflow the sole production path.

For a container demonstration:

```sh
docker compose up --build -d
docker compose exec api python -m backend.manage admin
```

Open http://localhost:8080. Nginx routes web and API requests to separate containers. SQLite lives on a named Docker volume, so records survive container replacement. Stop with `docker compose down`; do not add `-v` unless you intend to remove the database volume.

## Verification and telemetry

```sh
python -m unittest discover -s backend/tests -v
npm run typecheck
npm run build
```

Tests cover account validation, authorization, catalog filtering, bag CRUD, reviews, wishlists, checkout totals, concurrent stock changes, atomic rollback, duplicate checkout requests, order isolation, historical prices, state transitions, cancellation, rate limiting, origin checks, and product administration.

`/api/health` checks the database and reports the service version and deployed commit. Responses include `X-Request-ID` and `Server-Timing`. Structured request logs contain the route, HTTP status, duration, and request ID, without request bodies, passwords, or cookies. The admin activity log records management changes.

See [the demonstration guide](docs/demonstration.md) for a concise recording sequence addressing the instructor's feedback.

## Assets

Product illustrations are original SVGs generated by `scripts/catalog-art.py`. The landscape image is supplied by [Unsplash](https://images.unsplash.com/photo-1464822759023-fed622ff2c3b). Fonts are DM Sans and Manrope, available under the SIL Open Font License.
