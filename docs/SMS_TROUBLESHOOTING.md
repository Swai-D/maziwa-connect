# SMS: when messages do not arrive

The app sends farmer receipts through messaging-service.co.tz (NextSMS). A message goes through three steps, and each can fail on its own:

| Step | Where you see it | Typical cause when it fails |
|---|---|---|
| 1. The app asks the provider | **SMS** page in the app: status `FAILED` with a reason | Mode is not `live`; wrong username or password (the reason says "not accepted"); no network from the server |
| 2. The provider accepts or refuses | Same page: `FAILED` with "Provider refused the message: ..." | Sender name not approved for the account; not enough credit; bad number |
| 3. The phone network delivers | **Only** in the provider's own reports (NextSMS dashboard, Reports or Logs). The app shows `SENT` when step 2 passed | Sender name not registered with the Tanzanian networks; handset off; network filtering |

`SENT` in the app means *the provider took the message*, not *the phone received it*.

## Quick check

```
npm run sms:check -- --org <organizationId>
npm run sms:check -- --org <organizationId> --to 0712345678 --send
```

The first line shows the settings the app really uses (mode, username, sender name; never the password), the account balance, and the provider's answer to a test message. With `--send` it sends one real message and prints the provider's answer. Run it on the production server, because that is where the settings and the network are.

## If the provider's dashboard shows the message but the phone gets nothing

Open that message in the provider's Reports or Logs and read its status and description. Then:

- **Pending for a long time, or undeliverable / rejected by operator:** the sender name (for example `BUFFALO`) is probably not registered for the networks. Ask the provider to register it, or send with the sender name they have already registered, and set it in Settings > SMS.
- **Delivered:** the network delivered it. Check the number saved on the farmer (it must be 255 followed by 9 digits).
- **Rejected for credit:** top up.

## Settings

Saved in Settings > SMS for each shop (these win), otherwise from `SMS_MODE`, `SMS_USERNAME`, `SMS_PASSWORD`, `SMS_FROM`, `SMS_BASE_URL` (see `.env.example`).
