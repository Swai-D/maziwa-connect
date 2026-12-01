/** Support contact shown on the Help pages. Set in the environment; any that is not set is simply not shown. */
export function supportContact() {
  const phone = (process.env.SUPPORT_PHONE ?? "").replace(/[^\d+]/g, "");
  const email = (process.env.SUPPORT_EMAIL ?? "").trim();
  const ok = /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/.test(email);
  return { phone: /^\+?\d{7,15}$/.test(phone) ? phone : null, email: ok ? email : null };
}
