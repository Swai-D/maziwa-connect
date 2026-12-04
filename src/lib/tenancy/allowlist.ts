/** Database calls on organisation-owned data that deliberately do not filter by organisation, and why.
 *  Anything new must be added here with a reason, which forces a review. Key: "file::model.operation". */
export const ALLOWED: Record<string, string> = {
  "lib/platform/queries.ts::subscriptionPayment.findMany": "Platform ledger: the platform's own revenue records across shops (amounts the shops paid the platform; nothing from a shop's dairy data).",
  "lib/platform/queries.ts::subscriptionPayment.aggregate": "Platform ledger: totals the platform's own revenue records across shops.",
  "lib/platform/queries.ts::paymentNotice.count": "Platform inbox: counts open 'we have paid' messages across shops.",
  "lib/platform/actions.ts::subscriptionPayment.count": "Plan deletion: checks whether any shop's payment used the plan, across shops.",
  "app/login/actions.ts::user.findUnique": "Sign-in finds the person by email, which is unique across the platform; the session then carries their organisation.",
  "app/track/page.tsx::delivery.findMany": "Public tracking: a random 10-character code (unique across shops) plus the last four phone digits, throttled; finds at most one delivery and shows only what the farmer was texted.",
  "lib/deliveries/actions.ts::delivery.findUnique": "Checks that a new tracking code is not used by any shop yet; codes are unique across the platform and only the id comes back.",
  "app/verify/[code]/page.tsx::receipt.findUnique": "Public check by a 60-bit random code; shows only what is printed on the paper.",
  "app/verify/[code]/page.tsx::farmerStatement.findUnique": "Public check by a 60-bit random code; shows only what is printed on the paper.",
  "lib/users/actions.ts::user.findUnique": "Email addresses are unique across the platform, so the check for a duplicate has to look everywhere.",
  "lib/bank/dispatch.ts::paymentRequest.findFirst": "Runs inside the approval transaction, after the delivery was loaded with its organisation.",
  "lib/bank/dispatch.ts::paymentRequest.updateMany": "Retry: the request was found through its organisation-checked delivery in the same transaction.",
  "lib/bank/dispatch.ts::deliveryEvent.create": "History row for a delivery that was loaded with its organisation in the same transaction.",
  "lib/bank/notify.ts::paymentRequest.findFirst": "Webhook sender: the id comes from a request this system just created for that bank client.",
  "lib/bank/service.ts::deliveryEvent.create": "History row for a delivery reached through the bank client's own, organisation-checked payment request.",
  "lib/bank/service.ts::paymentRequest.findFirst": "Re-read of the request this transaction just updated, found earlier by id and bank client.",
  "lib/deliveries/approvals.ts::deliveryEvent.create": "History row for a delivery that was loaded with the person's organisation and centre first.",
  "lib/sms/service.ts::smsMessage.updateMany": "Claims a message by the id of a row this system queued; the sender runs outside any request.",
  "lib/sms/service.ts::smsMessage.update": "Records the outcome of a message this system queued; the sender runs outside any request.",
};
