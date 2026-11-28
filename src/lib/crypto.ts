import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** AES-256-GCM for secrets kept in the database (farmer payout accounts, later SMS and LLM keys).
 *  Stored as "v1:<iv>:<tag>:<ciphertext>" in base64. The key never leaves the server. */
function envKey(): Buffer {
  const key = Buffer.from(process.env.APP_ENCRYPTION_KEY ?? "", "base64");
  if (key.length !== 32) {
    throw new Error("APP_ENCRYPTION_KEY must be 32 bytes in base64 (use: openssl rand -base64 32)");
  }
  return key;
}

export function encrypt(plain: string, key: Buffer = envKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

/** Throws if the text was tampered with or the key is wrong. */
export function decrypt(stored: string, key: Buffer = envKey()): string {
  const [version, iv, tag, body] = stored.split(":");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Unknown encrypted format");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
}
