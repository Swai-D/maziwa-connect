---
title: Privacy Policy
summary: How {{service}} collects, uses, shares and protects personal data, and the rights people have over it.
updated: 2026-12-08
version: 1.1
---

## 1. About this policy

{{service}} is a platform for milk collection centres, cooperatives and dairy businesses in Tanzania ("shops"). It records milk deliveries, grading, approvals, payments to farmers, SMS receipts and statements, and gives shops tools such as farmer scores, milk forecasts and early warnings. The platform is operated by {{company}}, {{address}} ("we", "us", "our").

{{registrationLine}}

This policy explains which personal data we handle, why we handle it, who can see it, how we protect it, and what rights you have. It covers the {{service}} web application, the public receipt-check and delivery-tracking pages, SMS messages sent through the platform, and the bank API. It is written to follow the Personal Data Protection Act, 2022 of Tanzania (the "Act").

> In short: a farmer's records belong to the farmer's own collection centre. We process them only to run the platform for that centre. We never sell personal data, and we share it with a bank or an insurer only when the farmer has agreed.

## 2. Our role: controller and processor

| Data | Who decides why and how it is used | Our role |
|---|---|---|
| Farmer, delivery, payment and herd records of a shop | The shop (cooperative or collection centre) | Processor: we host and process the data on the shop's instructions, under our agreement with the shop |
| Accounts of people who use the platform, subscription and billing records, security logs | We do | Controller |
| De-identified data used for analysis (section 7) | We do, within the limits in this policy | Controller |

A farmer who wants to use a right described in section 11 should contact their collection centre first. We help the centre to respond. A farmer may also contact us directly.

## 3. Personal data we handle

| Whose data | What | Where it comes from |
|---|---|---|
| Farmers | Name, phone number, farmer number, collection centre, preferred language, payout details (bank or mobile-money account), deliveries (date, litres, temperature, quality measurements, grade, price, amount, status), herd details (sex, breed, birth date, status, vaccinations), consent records with dates, receipts and statements | Entered by the shop's staff, and created by the platform from the shop's delivery records |
| Shop staff and managers | Name, email address, phone number if given, role, collection centre, language, password (stored only as a one-way hash), sign-in and action history (audit log) | You, or your shop's administrator |
| Shops | Plan, subscription dates, subscription payments, contacts | The shop's administrator and our platform team |
| Visitors to public pages | The receipt code you type, your IP address (used to limit repeated wrong guesses), and technical logs | You and your browser |

Payout details and other financial information are treated as sensitive. They are processed only on the basis of the farmer's recorded consent, and only for the purposes in section 4.

## 4. Why we use personal data

| Purpose | Basis |
|---|---|
| Record deliveries, grading, prices and approvals | The shop's agreement with the farmer, and the shop's legitimate business needs |
| Pay farmers through the shop's bank, and send SMS receipts and statements | The farmer's consent to share payment details, and the shop's agreement with the farmer |
| Prepare a credit-readiness profile to share with a bank | The farmer's separate consent |
| Prepare herd and delivery data for an insurer and check insurance eligibility | The farmer's separate consent |
| Calculate farmer scores, milk forecasts and early warnings for the shop | The shop's legitimate interest in running its collection centre well |
| Run accounts, keep the platform secure, prevent fraud and keep audit records | Our agreement with the shop, our legitimate interests and legal obligations |
| Provide support and billing | Our agreement with the shop |
| Improve and test models using de-identified data | The farmer's separate analysis consent (sections 5 and 7) |
| Comply with the law and respond to lawful requests from authorities | Legal obligation |

We do not use personal data for advertising, and we do not sell it.

## 5. Consent

For each farmer the platform records four separate consents, each with its date:

1. **Payments and statements.** Payment details may be sent to the shop's bank, and statements may be issued.
2. **Credit profile.** A credit-readiness profile built from delivery records may be shared with banks.
3. **Insurance.** Herd and delivery data may be shared with insurers.
4. **Analysis.** Delivery and herd data, without name or phone number, may be used in de-identified form to analyse and improve models (section 7).

Each consent is optional and independent of the others. Not giving the credit, insurance or analysis consent does not stop a farmer's deliveries from being recorded. A farmer can withdraw any consent at any time through their collection centre. After withdrawal we stop using the data for that purpose. Withdrawal does not affect processing that was lawful before it.

## 6. Who we share personal data with

| Recipient | What is shared | Why |
|---|---|---|
| The farmer's shop and its authorised staff | Records of that shop's own farmers | To run the collection centre |
| The shop's bank | Farmer name, payout account, amount and payment reference | To make the payments the shop approved |
| Banks | Credit-readiness profile | Only with the farmer's credit consent |
| Insurers | Herd and delivery data | Only with the farmer's insurance consent |
| SMS provider | Phone number and message text | To deliver receipts and alerts |
| Hosting, database and backup providers | Data stored on their systems, with secrets and backups encrypted | To host the platform and keep backups |
| Authorities, courts and regulators | What the law requires | Legal obligation |

Our providers act on our instructions and are bound by contracts that require them to protect the data. One shop can never see another shop's data: the platform keeps shops technically separate, and this is tested. Our platform team sees counts and last-activity times, not names, prices or payments, and there is no "sign in as the shop" feature. Every action our team takes on a shop is written to the shop's own log.

## 7. Scores, forecasts, AI and analysis

- **Scores and forecasts.** Farmer scores, insurance eligibility checks, milk forecasts and early warnings are calculated from delivery records using published rules and statistics. They help people decide. They do not decide a grade, a price, a payment, a loan or an insurance cover, and staff always review them. The Models page in the application shows how each one works. A farmer may ask for a person to review any score or alert that concerns them.
- **Assistant.** The assistant answers only from the signed-in person's own shop figures. It never shows phone numbers or payout details. By default it uses built-in answers and sends nothing outside the platform. A shop may switch on an AI model from a provider it chooses, using its own API key, after its administrator agrees in Settings. Then each question, recent conversation, and the shop's figures needed to answer are sent to that provider. Names of registered farmers are replaced by codes first, and long numbers and email addresses typed into a question are hidden. Other personal details that a person types may still be sent, so do not type them. The provider processes the data under its own terms with the shop, and may be outside Tanzania.
- **Analysis and model improvement.** We use one controlled, de-identified source. Names, phone numbers, farmer numbers and free-text notes are removed. Shops, centres and farmers are replaced by one-way codes. Dates are reduced to the day or the month. Only farmers who gave the separate analysis consent are included, and a farmer who withdraws it disappears from this source at once. Analysts use personal, read-only logins that we approve in writing for a stated purpose and record in an access register. We do not try to re-identify anyone, and we do not allow others to.

## 8. Transfers outside Tanzania

Some of our providers, such as hosting, database or backup storage, may store or process data outside Tanzania. We choose providers with appropriate security and we encrypt backups. Where the Act requires a safeguard, an approval or a permit for a transfer, we put it in place before the transfer. You can ask us for the current list of providers and storage regions.

## 9. How we protect personal data

- Connections use HTTPS. Secrets and payout details are encrypted in storage, and passwords are stored only as one-way hashes.
- Access depends on role: each person sees only what their job needs.
- Payments follow a maker-checker rule: the person who prepares a payment is not the person who approves it.
- The application locks after 15 minutes without activity, and sign-in sessions end after 8 hours.
- Important actions are written to an audit log.
- Backups are made automatically, encrypted, and copied to a second provider.
- Repeated wrong guesses on public pages are blocked.

No system is perfectly secure. If personal data is lost, stolen or disclosed without authority, we will contain the problem, find out who is affected, tell the affected shops promptly, and notify the Personal Data Protection Commission and the people concerned as the law requires.

## 10. How long we keep personal data

We keep personal data only as long as it is needed for the purposes in this policy and as long as accounting, audit, tax and other laws require. Delivery, payment and audit records are kept while a shop's account is active and afterwards for the period the shop and the law require. Backup copies are thinned automatically, and the oldest are deleted after up to twelve months. When a shop's account is closed, its records are kept in a closed state for the required period, and are then deleted or returned to the shop on its written instruction.

## 11. Your rights

Under the Act you can, in the circumstances the Act sets out:

- be told how your data is used, which this policy does to explain;
- ask for access to the data we hold about you;
- ask us to correct data that is wrong or out of date;
- ask us to delete data, or to stop using it;
- object to a use of your data;
- withdraw a consent you gave;
- ask a person to review a score or alert that concerns you; and
- complain to the Personal Data Protection Commission of Tanzania.

To use a right, contact your collection centre or contact us (section 15). We may need to confirm who you are first. We will answer without undue delay. We may refuse or limit a request where the law allows or requires it, for example where records must be kept for accounting or audit, and we will explain why. Data deleted from live records leaves backups as they are replaced on schedule (section 10).

## 12. Cookies and similar technologies

We use only cookies that the service needs to work. We do not use advertising or tracking cookies.

| Name | Purpose | Lifetime |
|---|---|---|
| mc_session | Keeps you signed in | Up to 8 hours |
| mc_lang | Remembers your language | Up to 1 year |

The lock screen keeps your name and email address in your browser's session storage for the current tab, so that it only has to ask for your password again. It is cleared when you close the tab or sign out.

The sign-in pages load typefaces from Google Fonts, so your browser contacts Google's servers when those pages open.

## 13. Public pages

Anyone who holds a receipt or statement code can open the check page without signing in. It shows what is printed on the paper and whether the record still matches what was issued. Codes are long and random, and repeated wrong guesses are blocked. Share a code only with people you want to see that receipt. The delivery-tracking page needs the order number and the last four digits of the farmer's phone number, and shows only that one delivery.

## 14. Children

The service is for use by adults who work in or with collection centres. We do not knowingly create accounts for anyone under 18.

## 15. Changes, contact and complaints

We may update this policy. The date and version at the top show when it last changed. We will tell shops about important changes in the application.

Contact: {{company}}, {{address}}. {{contactLine}}

Data protection officer: the person we name for this role, reachable through the contact above. If you are not satisfied with our answer, you may complain to the Personal Data Protection Commission of Tanzania.

See also our [Terms of Service](/terms).
