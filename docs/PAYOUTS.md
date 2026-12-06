# Mobile-money payouts (Selcom)

Farmers who are paid by mobile money are paid through **Selcom**, straight to their wallet (M-Pesa, Airtel Money, Mixx by Yas, HaloPesa, T-Pesa).
Farmers who are paid to a bank account still go to the bank, exactly as before. The bank API stays in place for when a bank is connected.

## How a payment moves

1. The manager approves the delivery (maker-checker is unchanged).
2. If the farmer is paid by mobile money and the payout mode is on, the payment request is created under the built-in client **"Selcom (mobile money)"** and the delivery becomes *Sent for payment* (the same status a bank request gets).
3. The app signs a request and calls Selcom `POST /v1/transaction/process`. Selcom accepts it (*Payment accepted*), then confirms (*Paid*) or refuses (*Failed*).
4. On *Paid* the farmer gets the usual "paid" SMS, and the receipt reference is Selcom's receipt number.
5. If Selcom is still working, the app asks again after a few seconds. After that, **Payments > Check status** (or `npm run payouts:reconcile` on a schedule) asks again. Asking never sends money.

Safety rules in the code:
- A request is submitted **once**. After a timeout or an "ambiguous" answer the app never sends it again; it only asks Selcom for the status using the same transaction id.
- A retry after a real failure uses a **new** transaction id (`attempts` counts them).
- Amounts are whole shillings. A number whose network is not recognised is refused before anything is sent (the number is mapped by prefix: 074/075/076 M-Pesa, 068/069/078 Airtel, 065/067/071 Mixx by Yas, 061/062 HaloPesa, 073 T-Pesa).
- Bank officers cannot approve or mark Selcom payments; the built-in client has no usable API key.
- Keys are saved encrypted (Settings > Mobile money) and never written to the audit log.

## Modes (Settings > Mobile money)

| Mode | What happens |
|---|---|
| Off | Every payment goes to the bank (default) |
| Practice (mock) | Nothing leaves the system. A wallet number ending **00** fails, ending **99** stays "in progress" until checked, anything else is paid |
| Sandbox | Selcom's test environment (`https://sandbox.selcom.business`), no real money |
| Live | `https://api.selcom.business/v1`, real money |

Sandbox and Live need the API key, the private key and the Origin. Until all three are saved the app keeps using the bank, so a half-finished setup can never lose a payment.

## What you must get from Selcom (the app cannot do this for you)

1. A Selcom Business developer account with **sandbox** access and a payout (Transaction API) credential.
2. An **API key** and an **RSA key pair**: you keep the private key, Selcom keeps the public key. Paste the private key (PEM) in Settings.
3. The **Origin**: the exact web address registered against the credential (for example `https://app.yourdomain.co.tz`).
4. The **server IP address** of the production server whitelisted by Selcom, if they require it.
5. For Live: a funded Selcom account balance and your business onboarding completed.

## Checking it works (before the demo)

On the production server (or your laptop with the same settings):

```
npm run payouts:check -- --org <organizationId>
npm run payouts:check -- --org <organizationId> --pay 0767XXXXXX --amount 1000
```

Step 1 sends a signed status query for a transaction that does not exist. An answer such as "not found" proves the key, the signature, the Origin and the IP were all accepted. "Refused the credentials" means one of those is wrong. `--pay` sends one sandbox payout; it refuses to run in Live without `--really`.

If Selcom answers but the digest is rejected, the signing string is the likely cause (the code signs `timestamp=<ts>&transId=...&...` in the order of `signed-fields`, RSA-SHA256, base64). The code was written from Selcom's published documentation and **has not been run against Selcom's sandbox yet**; the first real call is the real test.

## Demo script, 8 December

Prepare (the day before): payout mode **Sandbox** (or Practice if the keys are late), the shop's SMS in Live with sender name OTP, one farmer registered with **your own** wallet number as payout account and consent ticked (demo data has no payout accounts on purpose).

1. Record a delivery for that farmer (operator).
2. Approve it as a different person (manager). Say: the person who recorded it cannot approve it.
3. Open **Payments**: the request shows under "Selcom (mobile money)", then Payment accepted, then Paid with Selcom's receipt. The farmer's phone gets the SMS.
4. Show the farmer's statement, the audit log (Logs) and the receipt check page.
5. Show a failure on purpose in Practice mode: a farmer whose wallet number ends in 00. It shows Failed with a reason and a Retry button.
6. Close with: "When our bank is ready, the same flow uses the bank API; nothing here changes."

If Selcom is slow on the day, switch to Practice mode in Settings; the flow looks identical.

## Later

- Selcom's webhook (it only reports success) can replace polling; polling stays as the safety net.
- Register the wallet network per farmer for ported numbers.
- Collections (farmers/buyers paying in) are a separate Selcom product and are not part of this change.
