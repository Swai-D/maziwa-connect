/** Tanzanian mobile numbers. Stored as 255XXXXXXXXX (what the SMS and bank APIs expect). */
export function normalizeTzPhone(raw: string): string | null {
  let d = raw.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith("255")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^[67]\d{8}$/.test(d) ? `255${d}` : null;
}

/** 255712345678 -> +255 712 345 678 */
export function formatPhone(p: string): string {
  const m = /^255(\d{3})(\d{3})(\d{3})$/.exec(p);
  return m ? `+255 ${m[1]} ${m[2]} ${m[3]}` : p;
}

/** "••••1234": enough to recognise an account, not enough to use it. */
export function maskAccount(account: string): string {
  const digits = account.replace(/\s/g, "");
  return digits.length <= 4 ? "••••" : `••••${digits.slice(-4)}`;
}

/** 255712345678 -> 255*****678. For logs: enough to tell numbers apart, not enough to call anyone. */
export function maskPhone(p: string): string {
  return p.length > 6 ? `${p.slice(0, 3)}${"*".repeat(p.length - 6)}${p.slice(-3)}` : "***";
}
