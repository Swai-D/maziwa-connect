import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Models that belong to one organisation, directly (own organizationId) or through a parent that does. */
export const DIRECT = ["documentSequence", "center", "user", "farmer", "gradingProfile", "priceList", "delivery", "bankClient", "bankApiLog", "smsMessage", "setting", "auditLog", "receipt", "farmerStatement", "subscriptionPayment", "paymentNotice"] as const;
export const VIA_PARENT = ["priceListItem", "deliveryEvent", "paymentRequest", "idempotencyKey"] as const;
export const OWNED = [...DIRECT, ...VIA_PARENT];

const OPS = ["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy", "update", "updateMany", "delete", "deleteMany", "upsert", "create", "createMany"];
// A query is considered scoped when its arguments mention one of these.
const SCOPED = /organizationId|farmerScope\(|\bscope\b|deliveryScope\(|clientId|bankClientId|session\.userId/;

export type Finding = { file: string; line: number; model: string; op: string; text: string };

function files(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) && !p.includes(`${path.sep}tenancy${path.sep}`)) out.push(p);
  }
  return out;
}

/** The text between the opening ( of a call and its matching ). */
function args(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}

/** Calls in one source text that are not scoped to an organisation. */
export function scanSource(src: string, file = "sample.ts"): Finding[] {
  const out: Finding[] = [];
  const re = new RegExp(`\\b(?:db|tx)\\.(${OWNED.join("|")})\\.(${OPS.join("|")})\\(`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const text = args(src, m.index + m[0].length - 1);
    if (SCOPED.test(text)) continue;
    // `{ where, ... }`: the filter was built just above, so check how it was built.
    if (/\bwhere\s*[,}]/.test(text)) {
      const before = src.slice(Math.max(0, m.index - 1800), m.index);
      const def = before.lastIndexOf("const where");
      if (def >= 0 && SCOPED.test(before.slice(def))) continue;
    }
    out.push({ file, line: src.slice(0, m.index).split("\n").length, model: m[1], op: m[2], text: text.replace(/\s+/g, " ").slice(0, 110) });
  }
  return out;
}

/** Every database call on an organisation-owned model whose arguments never mention the organisation. */
export function findUnscoped(root = path.resolve(__dirname, "../..")): Finding[] {
  return files(root).flatMap((file) => scanSource(readFileSync(file, "utf8"), path.relative(root, file).split(path.sep).join("/")));
}
