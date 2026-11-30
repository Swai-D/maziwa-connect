# How Maziwa Connect separates shops

A **shop** is an *organisation* (a cooperative or dairy company). It can run several collection centers.

## Rules
1. Every record that belongs to a shop carries its `organizationId`, and every query filters by it.
2. A test (`src/lib/tenancy/isolation.test.ts`) reads the source and **fails the build** if a query on shop data has no organisation filter. Exceptions live in `src/lib/tenancy/allowlist.ts`, each with a written reason.
3. The session is re-checked against the database on every request (`requireSession`): active user, same role, same organisation, shop still allowed to use the system.
4. Center users additionally see only their own center (`farmerScope`).

## The platform tier
- `PLATFORM_ADMIN` lives only in one reserved organisation (`isPlatform = true`). That organisation holds no dairy data, so every shop query returns nothing for a platform admin.
- A shop can never create or assign the platform role (`isShopRole`, tested).
- Platform admins use `/platform` to add shops, renew, change plan, suspend/resume, reset the owner's password and close a shop (soft delete: records and audit trail are kept).
- **Privacy by design:** the platform sees counts (users, farmers, deliveries) and the last-activity time, never names, prices or payments. There is no "log in as the shop" button. If support is ever needed, the shop's own admin shows the problem.
- Every platform action is written to the platform's log and to the shop's own log, so the shop can see what the platform did.

## Subscription states (`src/lib/platform/subscription.ts`)
| State | When | Effect |
|---|---|---|
| active | before the end date (or no end date) | everything works |
| grace | up to 7 days after the end | everything works, warning banner |
| read-only | days 8 to 14 after the end | pages open, every change is refused; the bank API still works so money already sent can be confirmed |
| locked | after 14 days, or suspended, or closed | nobody can sign in; the bank API answers 403 |

A trial uses `trialEndsAt`; a paid shop uses `paidUntil`.

## Not built yet (after the demo)
- One web address per shop (`kilimo.maziwaconnect.co.tz`) or custom domains. Today everyone signs in at one address and the account decides the shop. Email addresses are unique across the whole platform, which is what makes this safe.
- Per-shop branding, per-plan limits (users, farmers), invoices, two-factor sign-in.
