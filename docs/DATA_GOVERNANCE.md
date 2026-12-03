# Data governance and privacy

How Maziwa Connect keeps one central, controlled source of data, and how that lines up with Tanzania's Personal Data Protection Act, 2022 (PDPA).

> **This is an engineering summary, not legal advice.** The legal points below come from public law-firm summaries (links at the end), not the statute. Before the pilot goes live, have a Tanzanian data-protection lawyer confirm them, register with the Personal Data Protection Commission (PDPC) and settle the open items in section 5.

## 1. One central source, with the privacy built in

Operational data lives in the shops' tables, which are walled off by `organizationId` (see `docs/TENANCY.md`). For **analysis and model training** there is exactly one approved path: the `analytics` schema.

| View | What it holds | Left out on purpose |
|---|---|---|
| `analytics.deliveries` | Day, litres, temperature, quality measurements, grade, price, amount, status | Names, phone numbers, delivery numbers, who recorded or approved it, rejection notes |
| `analytics.farmers` | Farmer code, shop code, center code, month joined, language | Name, phone, payout details, farmer number |
| `analytics.herd` | Sex, breed, birth month, status, last vaccination month | Animal tag or name, exact dates |

- Shops, centers and farmers appear only as **one-way codes** (salted SHA-256). The salt lives in a table only the database owner can read. There is no function an analyst can call to test a guess of a real id against a code. The same farmer has the same code in every view, so tables can be joined.
- **Only farmers who have given the separate analysis consent** (`analysisConsentAt` set) appear. Farmers without it do not exist in these views. The payments consent (`consentAt`) is for paying the farmer and does not open the data for analysis. A shop records or withdraws the analysis consent on the farmer's edit form, and a withdrawal removes the farmer from the views immediately. Existing farmers start with no analysis consent, so the views are empty until shops record it.
- Analysts connect with a **read-only login** in the role `analytics_ro`. It cannot read any other table (farmers, payments, audit log), the salt, or write anything.
- Dates are the day for deliveries and the month for everything else.

Tested on PostgreSQL 16: an analyst login sees only the rows of farmers who gave the analysis consent, and a farmer who has only the payments consent is not visible; reading `"Farmer"`, `"AuditLog"` or the salt is refused; a search of the output for names, phone, notes, farmer numbers and ids finds nothing. A test (`src/lib/analytics/views.test.ts`) fails if a personal column is ever added to a view.

### Giving someone access

1. A platform admin (the data owner) approves it, in writing, with the **purpose** (for example "train the milk forecast").
2. Create a personal login, never a shared one: `CREATE ROLE ana_jane LOGIN PASSWORD '...' IN ROLE analytics_ro;` and set an expiry: `ALTER ROLE ana_jane VALID UNTIL '2027-03-01';`
3. Write the grant in the access register below (who, purpose, date, expiry). Remove the login when the work ends: `DROP OWNED BY ana_jane; DROP ROLE ana_jane;`
4. Turn on `log_connections` at the database host so every connection is on record.

If the host does not allow migrations to create roles, the migration prints a notice instead of failing; create `analytics_ro` by hand and run the two grants at the end of `prisma/migrations/20261202120000_analytics_schema/migration.sql`.

**Access register** (keep up to date):

| Who | Purpose | Granted | Expires | Removed |
|---|---|---|---|---|
| | | | | |

## 2. The system already does

| PDPA expectation (per law-firm summaries) | In the system |
|---|---|
| Security measures: encryption, access control | Passwords hashed; secrets and payout accounts encrypted (`APP_ENCRYPTION_KEY`); role-based access; shops cannot see each other (tested); backups encrypted (`docs/BACKUP.md`) |
| Consent, clearly given and withdrawable | Farmer consent recorded for payments/statements, credit, insurance and analysis, each separate and with a date. Credit and insurance data are not shared, and no data enters the analytics views, without the matching consent |
| Use data only for the stated purpose | Models read only the fields listed on the AI page; the central source exposes only de-identified data of farmers who gave the analysis consent |
| Accountability | Every important action is in the audit log, including platform admins' actions on a shop (visible to the shop) |
| Retention: do not keep longer than needed | Backups thin out automatically (up to 12 months). Other data has **no** deletion schedule yet (see 5) |

## 3. Roles

- The **shop** (cooperative, collection center) decides why farmers' data is collected: it is the controller for its farmers. **Odessa Lab** runs the platform for it: a processor, working under a written agreement. For platform-wide data (subscriptions, backups) Odessa Lab is the controller. Confirm this split with the lawyer and put it in the shop contract.
- Name a **data protection officer** (the summaries say the law requires one). Their tasks: security controls, handling farmers' requests and complaints, compliance reports to the PDPC.

## 4. Breach and loss procedure

1. Contain it (rotate keys, disable accounts, take the app to maintenance).
2. Work out which shops and farmers are affected, and what data (the audit log and backups help).
3. Notify the PDPC and the affected shops promptly. The summaries say "promptly" without a fixed number of hours, so do not wait: tell the lawyer the same day.
4. Write down what happened, what was done, and what changes.

## 5. Open items before go-live

1. **Register** with the PDPC as controller/processor (the summaries say it is required; registration lasts five years).
2. **Financial data is sensitive data** under the Act (per the summaries): processing needs prior written consent. Check that the farmer consent wording and record meet "written", and that it covers payment details, credit scoring, insurance checks and use for model training. `consentAt` means payments and statements. The separate, explicit **"use my data for analysis and models"** consent now exists (`analysisConsentAt`, built December 2026) and the analytics views use it; the open part is the wording and the written record.
3. **Cross-border transfers:** data sent outside Tanzania needs an adequacy basis or safeguards and, per the summaries, a PDPC permit. Check where each of these is hosted: the database host's region, the offsite backup bucket, the SMS provider, and any AI provider used by the assistant. Prefer a region or provider that keeps data in Tanzania, or get the permit.
4. **Farmers' rights:** build a way to export one farmer's data and to correct or delete it on request (delete means removing it from live tables and letting it age out of backups; say so in the privacy notice).
5. **Retention schedule:** decide how long deliveries, messages and audit entries are kept, then enforce it.
6. **Privacy notice** to farmers, in Swahili, in plain words: what is collected, why, who sees it, how long, their rights, who to contact.
7. **Processor agreements** with the shops and with each sub-processor (database host, SMS, backup storage).
8. Penalties in the summaries are heavy (fines up to TZS 100 million; imprisonment for unlawful disclosure or destruction), so treat this as launch-blocking.

## Sources

- Clyde & Co, [Key obligations for data controllers and data processors under Tanzania's Personal Data Protection Act](https://www.clydeco.com/en/insights/2025/02/key-obligations-for-data-controllers-and-processor)
- DLA Piper, [Data Protection in Tanzania](https://www.dlapiperdataprotection.com/index.html?t=law&c=TZ)
