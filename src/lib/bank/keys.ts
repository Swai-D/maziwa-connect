import { createHash, randomBytes } from "node:crypto";

/** Bank API keys: "mzw_" + 32 random bytes. Only the SHA-256 hash is stored; the key is shown once.
 *  (The key is long and random, so a plain fast hash is the right tool here; slow password hashes
 *  such as bcrypt are for human-chosen passwords.) */
export const KEY_PREFIX = "mzw_";

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function generateApiKey(): { key: string; hash: string } {
  const key = KEY_PREFIX + randomBytes(32).toString("base64url");
  return { key, hash: hashApiKey(key) };
}

/** "Bearer mzw_..." -> "mzw_..." (null for anything else). */
export function bearerToken(header: string | null | undefined): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return m && m[1].startsWith(KEY_PREFIX) && m[1].length >= 20 && m[1].length <= 200 ? m[1] : null;
}
