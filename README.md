# Maziwa Connect

Milk collection-center platform for Tanzania. A collection-center operator records a farmer's
milk delivery and its quality tests; the system grades the milk (TDB raw-milk grading rules),
prices it, routes the price for approval, sends the payment request to the bank through an API,
texts the farmer a receipt, and keeps every record. The center only passes the data through;
the bank pays the farmer (mobile money or bank account).

Built for the Tanzania IndabaX 2026 Startup–Developer Challenge (Agrismart, dairy track).

See [docs/PLAN.md](docs/PLAN.md) for the product plan, data flow, API sketch and PR roadmap.

## Stack

Next.js 15 (App Router) · TypeScript · PostgreSQL · Prisma 6 · Zod · Vitest

## Getting started

```bash
cp .env.example .env          # set a real POSTGRES_PASSWORD (and the same one in DATABASE_URL),
                              # AUTH_SECRET and APP_ENCRYPTION_KEY
docker compose up -d db       # PostgreSQL on :5432
npm install
npm run db:generate
npm run db:migrate            # creates tables from prisma/schema.prisma
SEED_PASSWORD='a-long-password' npm run db:seed   # demo org + 4 users (admin|manager|operator|bank @maziwa.local)
npm run dev                   # http://localhost:3000  (health: /api/health)
```

## Deploy on Railway

The root `railway.json` configures Nixpacks to generate the Prisma client and build Next.js,
run committed Prisma migrations before a deploy, and check `/api/health`.

1. Create a Railway project from this GitHub repository and add a PostgreSQL service.
2. In the app service, add these variables:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (use your PostgreSQL service's name) |
   | `AUTH_SECRET` | A new stable secret; generate with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` |
   | `APP_ENCRYPTION_KEY` | A separate stable secret generated with the same command |
   | `APP_URL` | The app's public `https://` Railway domain, for receipt QR links |

   Keep both secrets unchanged between deployments. `RECEIPT_SECRET` is optional and defaults
   to `AUTH_SECRET`. SMS defaults to `mock`; configure SMS credentials and `SMS_MODE` only when
   the provider is ready.

3. Generate a public domain in the app service's Networking settings, then set `APP_URL` to it.
4. After the first deployment and migrations, seed the initial accounts once: temporarily set a
   strong `SEED_PASSWORD` service variable and run `railway run npm run db:seed`, then remove
   `SEED_PASSWORD`. The seed creates demo accounts that share that password; change or deactivate
   unused accounts after signing in. Do not run the seed as part of every deployment.
5. Enable backups for the PostgreSQL service. The application stores its persistent records there.

## UI

The dashboard uses the **Dason** admin template's compiled CSS, icon fonts and images (copied into
`public/assets`). Dason is a commercial template: keep this repository private and check that your
license covers redistribution in a product you sell.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run db:validate` | Validate the Prisma schema |
| `npm run db:seed` | Create the demo organisation and one user per role |

## Workflow

`main` is protected. Every change goes through a pull request; CI runs schema validation,
type check, tests and a production build.

## Help centre

Guides live in `content/help/{en,sw}/<category>/<slug>.md` and show under **Help** in the app. The "?" button in the top bar opens the guide for the current page (`src/lib/help/guide.ts`). A test fails when a menu page has no guide or a Swahili guide is missing. **When you change how a screen works, update its guide in both languages.** Set `SUPPORT_PHONE` / `SUPPORT_EMAIL` to show the contact box.
