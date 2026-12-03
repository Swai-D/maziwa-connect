# Legal pages: Privacy Policy and Terms of Service

Two public pages, readable without signing in: `/privacy` and `/terms`. They are linked from the sign-in screen and from the footer of every page inside the app, in English and Swahili.

> **These texts are a professional draft, not legal advice.** A Tanzanian advocate must review them before go-live. Until the owner sets `LEGAL_REVIEWED=true`, both pages show a "draft awaiting legal review" notice.

## Where things are

| What | Where |
|---|---|
| The texts | `content/legal/{en,sw}/{privacy,terms}.md` (Markdown with a small front-matter block: title, summary, updated, version) |
| Loading and placeholders | `src/lib/legal/core.ts` (pure, tested) and `content.ts` |
| The pages | `src/components/legal/LegalPage.tsx`, `src/app/privacy/page.tsx`, `src/app/terms/page.tsx` |
| Public access | `src/middleware.ts` lets `/privacy` and `/terms` through without a session |
| Tests | `src/lib/legal/legal.test.ts` |

## Settings (environment)

Company details are never typed into the texts. They are placeholders filled from the environment, each with a safe default (see `.env.example`):

`LEGAL_SERVICE_NAME`, `LEGAL_COMPANY_NAME`, `LEGAL_COMPANY_ADDRESS`, `LEGAL_REGISTRATION_NO`, `LEGAL_PRIVACY_EMAIL` (falls back to `SUPPORT_EMAIL`, and `SUPPORT_PHONE` is shown too), `LEGAL_REVIEWED`.

## Changing the texts

1. Edit **both** languages. A test fails if the numbered sections differ, if a Swahili text is a copy of the English, or if a text uses an unknown `{{placeholder}}`.
2. Raise `version` and `updated` in **both** files. A test fails if the two languages disagree.
3. Tell shops about important changes (the Terms say we will).

Two other tests keep the texts honest. One fails if the app sets a cookie the policy does not list. The other fails if the grace and read-only days in the Terms stop matching `docs/TENANCY.md`.

## Decisions for the owner and the advocate

Each of these is written in the texts as a position the founders can change. Confirm or change them with the advocate:

1. **Roles.** The shop is the controller and we are the processor (as in `docs/DATA_GOVERNANCE.md`). Confirm this and put it in the shop contract with a data processing agreement.
2. **Service name and operator.** The app screens say "Agrismart", the repository says "Maziwa Connect", and the operator is named as "Odessa Lab Technologies" by default. Set the legal name and registration number once the company is registered.
3. **Payments.** The Terms say the service is not a bank or payment provider and never holds money. Ask whether any licence is needed for sending payment instructions.
4. **Liability cap and indemnity.** The cap is twelve months of fees; the shop indemnifies us for unlawful data. Both are commercial choices.
5. **Retention.** The policy promises records are kept for the legally required period and backups for up to twelve months. A real retention schedule is still an open item in `docs/DATA_GOVERNANCE.md` (section 5).
6. **Consent for analysis.** Done: farmers now have a separate analysis consent (`analysisConsentAt`) and the analytics views use only it. Confirm the wording of the consent line with the advocate, and whether it must be recorded in writing (signed form or a message the farmer replies to).
7. **Transfers outside Tanzania.** The policy says some providers may store data abroad and that safeguards or permits will be in place. Check where the database, backups and SMS are hosted and whether a permit is needed.
8. **Data protection officer and PDPC registration.** The policy refers to both. Name the officer and register.
9. **Google Fonts.** The sign-in pages load fonts from Google, which the policy discloses. Hosting the fonts ourselves would remove that.
10. **Dispute resolution.** Customer disputes go to Tanzanian courts after discussion; the founders' own agreement uses arbitration in Dar es Salaam.
11. **Acceptance.** The pages are linked, but there is no "I agree" tick box at sign-up or sign-in yet. Ask the advocate whether the Terms need explicit acceptance, and add it if so.
