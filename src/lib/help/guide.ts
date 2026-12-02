/** Which guide the "?" button in the top bar opens on each page. Longest matching path wins. A test fails when a page
 *  in the side menu has no entry here, or points at a guide that does not exist. */
export const PAGE_GUIDE: Record<string, string> = {
  "/dashboard": "daily-work/dashboard",
  "/new-delivery": "deliveries/record-a-delivery",
  "/deliveries": "deliveries/find-a-delivery",
  "/approvals": "deliveries/approve-a-delivery",
  "/prices": "deliveries/grades-and-prices",
  "/payments": "payments/pay-farmers",
  "/farmers": "farmers/add-a-farmer",
  "/sms": "admin/sms-messages",
  "/assistant": "daily-work/assistant",
  "/bank-api": "admin/bank-api-setup",
  "/logs": "admin/logs",
  "/settings": "admin/users-and-roles",
  "/subscription": "admin/subscription-and-plan",
  "/models": "daily-work/ai-and-models",
  "/platform": "platform/shops",
  "/platform/plans": "platform/plans-and-payments",
  "/platform/payments": "platform/plans-and-payments",
  "/platform/notices": "platform/payment-notices",
  "/platform/backups": "platform/backups",
  "/platform/shops": "platform/shops",
};

/** The guide for a page, as "category/slug", or null (the button then opens the help home). */
export function guideForPath(pathname: string): string | null {
  let best: string | null = null;
  for (const prefix of Object.keys(PAGE_GUIDE)) {
    if ((pathname === prefix || pathname.startsWith(`${prefix}/`)) && (best === null || prefix.length > best.length)) best = prefix;
  }
  return best ? PAGE_GUIDE[best] : null;
}
