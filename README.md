# ENSF 519 Outdoor Gear Storefront

**WATCH THE RECORDING HERE: https://www.youtube.com/watch?v=vcYTAIXLGC8&feature=youtu.be**

An outdoor equipment storefront built by Umar Khan for the ENSF 519 DevOps final project. The app supports customer data entry, validation, persistent records, and create/read/update/delete operations. It uses **Next.js + TypeScript** for the frontend and **Python + FastAPI** for all commerce logic.

Live storefront: https://ensf519-northline.umar5426.workers.dev

## Run locally

Requires Node.js 22+ and Python 3.12+.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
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

The payment step is deliberately simulated. It never requests card numbers, collects money, or ships physical goods. The flat 5% demo tax is illustrative. The product catalog and product stories are demonstration content.

## Architecture

The production site runs entirely on Cloudflare. Workers Static Assets serves the exported Next.js storefront. Requests under `/api/*` run the Python FastAPI application through the Workers ASGI adapter, with a native `DB` binding to D1. The frontend and API share one HTTPS origin. Database API tokens are unnecessary in the deployed Worker.

Local development runs Next.js and FastAPI separately, with Next.js forwarding API requests to port 8000. Local records use SQLite.

Prices use integer cents. Checkout stores an immutable item and address snapshot. One SQL insertion runs validation and inventory/coupon/order-item triggers in the same transaction. A failed stock check rolls back the whole order. Idempotency keys prevent duplicate checkout requests from creating duplicate orders. Cancellation restores inventory once, and the fulfilment state machine prevents reopening cancelled orders.

## Deploy to Cloudflare

Requires Node.js 22+, Python 3.12+, and [uv](https://docs.astral.sh/uv/). `wrangler.jsonc` selects the `ensf519-northline` Worker and its existing D1 database.

```sh
npm ci
npm run build:cloudflare
uv run --group dev pywrangler deploy --dry-run
npm run deploy:cloudflare
```

Authenticate Wrangler to the intended Cloudflare account before deploying. `npm run build:cloudflare` creates the static storefront in `out/` and copies only runtime Python modules into `.cloudflare/source/`. Pywrangler installs the Python dependencies for the Workers runtime and packages the API. Build output, credentials, and local databases are ignored by Git.

For a fresh account, create a D1 database, update its identifiers in `wrangler.jsonc`, apply `backend/schema.sql`, and seed the catalog using the database management command with private D1 API credentials. Existing records must be preserved on subsequent deployments. The production database was initialized with all 16 products and `TRAIL10` before deployment.

The primary paths are `/`, `/shop`, `/products?slug=ridgeline-35`, `/account`, `/checkout`, `/orders?id=ORDER_ID`, and `/admin`. Product and order identifiers use query parameters so the storefront can be statically exported. `/api/health` checks D1; `/api/docs` exposes the API reference.

## Administrator access

A private, expiring invitation allows the selected store owner to set their own password at `/setup`. The invitation token is passed in the URL fragment, removed from browser history on load, and sent only in the setup request body. Only its SHA-256 digest is stored in D1. Account creation atomically consumes the invitation; invalid, expired, reused, or wrong-email invitations cannot create an administrator. Normal registration always creates customer accounts and cannot claim an email reserved by an active invitation.

For local development, `npm run db:admin` remains available. No default administrator password is committed. Passwords use salted PBKDF2-SHA256; Workers uses the platform-supported 100,000 iterations, while local Python uses 600,000. Sessions use random HTTP-only, SameSite cookies and HTTPS Secure cookies in production.

## CI/CD and containers

Every push to `main` and every pull request runs the Python integration suite, TypeScript checks, and the Cloudflare production build in GitHub Actions. These verification jobs do not require cloud secrets.

The Cloudflare deployment job runs after verification when repository variable `CLOUDFLARE_DEPLOY_ENABLED=true` and secret `CLOUDFLARE_API_TOKEN` are configured. The token must allow Workers deployment and D1 access for the selected account. The job deploys the verified source and checks the public API health endpoint. The initial deployment was performed through the authenticated Cloudflare connection; enabling automatic CI deployment requires configuring that repository secret.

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
npm run build:cloudflare
```

Tests cover account validation, authorization, catalog filtering, bag CRUD, reviews, wishlists, checkout totals, concurrent stock changes, atomic rollback, duplicate checkout requests, order isolation, historical prices, state transitions, cancellation, rate limiting, origin checks, and product administration.

`/api/health` checks the database and reports the service version and deployed commit. Responses include `X-Request-ID` and `Server-Timing`. Structured request logs contain the route, HTTP status, duration, and request ID, without request bodies, passwords, or cookies. The admin activity log records management changes.

See [the demonstration guide](docs/demonstration.md) for a concise recording sequence addressing the instructor's feedback.

## Assets

Product illustrations are original SVGs generated by `scripts/catalog-art.py`. The landscape image is supplied by [Unsplash](https://images.unsplash.com/photo-1464822759023-fed622ff2c3b). Fonts are DM Sans and Manrope, available under the SIL Open Font License.
