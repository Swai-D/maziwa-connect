/** One CSV cell. Quoted when needed. A cell that starts with = + - @ (or a tab/return) is prefixed with an apostrophe
 *  so a spreadsheet shows it as text instead of running it as a formula. Numbers are written as they are. */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n"; // BOM so Excel reads UTF-8
}
