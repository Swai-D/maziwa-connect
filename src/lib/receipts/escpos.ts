import { createT, type Locale } from "@/i18n";
import { gradeLabel } from "@/lib/ui/status";
import { optionLabel, paramLabel } from "@/lib/grading/labels";
import type { ReceiptData } from "./core";

/** Raw ESC/POS bytes for a thermal printer (58 mm = 32 characters wide, 80 mm = 48). Plain ASCII only. */
const ESC = 0x1b;
const GS = 0x1d;

const ascii = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e]/g, "?");

const date = (iso: string) => iso.slice(0, 10);
const money = (n: number) => Math.round(n).toLocaleString("en-US");

export function receiptEscPos(data: ReceiptData, locale: Locale, verifyUrl: string, code: string, width: 58 | 80): Buffer {
  const t = createT(locale);
  const cols = width === 80 ? 48 : 32;
  const out: number[] = [];
  const raw = (...b: number[]) => out.push(...b);
  const text = (s: string) => raw(...Buffer.from(ascii(s) + "\n", "latin1"));
  const align = (n: 0 | 1) => raw(ESC, 0x61, n);
  const bold = (on: boolean) => raw(ESC, 0x45, on ? 1 : 0);
  const rule = () => text("-".repeat(cols));
  const pair = (l: string, r: string) => {
    const a = ascii(l);
    const b = ascii(r);
    const gap = Math.max(1, cols - a.length - b.length);
    text(a.length + b.length + 1 > cols ? `${a}\n${" ".repeat(Math.max(0, cols - b.length))}${b}` : `${a}${" ".repeat(gap)}${b}`);
  };

  raw(ESC, 0x40); // reset
  align(1);
  bold(true);
  text(data.organization);
  bold(false);
  text(data.center);
  text(t(data.kind === "PAYMENT" ? "receipt.title.PAYMENT" : "receipt.title.DELIVERY"));
  text(`${data.number}  ${date(data.issuedAt)}`);
  align(0);
  rule();
  pair(t("receipt.order"), data.delivery.number);
  pair(t("receipt.farmer"), data.farmer.name);
  pair(t("receipt.farmerCode"), data.farmer.code);
  pair(t("receipt.receivedOn"), date(data.delivery.receivedAt));
  pair(t("receipt.litres"), String(data.delivery.litres));
  pair(t("receipt.grade"), gradeLabel(data.delivery.grade, t));
  if (data.delivery.readings.length) {
    rule();
    for (const r of data.delivery.readings) pair(paramLabel(t, r.key), typeof r.value === "string" ? optionLabel(t, r.value) : `${r.value}${r.unit ? ` ${r.unit}` : ""}`);
  }
  rule();
  if (data.delivery.pricePerLitre !== null) pair(t("receipt.pricePerLitre"), `TZS ${money(data.delivery.pricePerLitre)}`);
  bold(true);
  pair(t("receipt.total"), data.delivery.total === null ? t("receipt.notPriced") : `TZS ${money(data.delivery.total)}`);
  bold(false);
  if (data.payment) {
    pair(t("receipt.bankRef"), data.payment.reference);
    pair(t("receipt.paidOn"), date(data.payment.paidAt));
  }
  rule();
  align(1);
  text(t("receipt.scanToVerify"));
  // Native QR: model 2, size 5, error correction M, then store and print.
  const url = Buffer.from(verifyUrl, "latin1");
  const len = url.length + 3;
  raw(GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0);
  raw(GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, width === 80 ? 6 : 5);
  raw(GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31);
  raw(GS, 0x28, 0x6b, len & 0xff, len >> 8, 0x31, 0x50, 0x30, ...url);
  raw(GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30);
  text("");
  text(code);
  text(t("receipt.thanks"));
  raw(0x0a, 0x0a, 0x0a);
  raw(GS, 0x56, 0x42, 0x00); // feed and cut
  return Buffer.from(out);
}
