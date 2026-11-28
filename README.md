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
