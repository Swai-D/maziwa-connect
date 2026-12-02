import crypto from "node:crypto";
import fs from "node:fs";
import { pipeline } from "node:stream/promises";

/**
 * Backup file format: "MZBK1\n" + 12-byte IV + AES-256-GCM ciphertext + 16-byte tag.
 * Anyone holding the key can read it; without the key it is noise, so a copy kept at another provider exposes nothing.
 * The tag is checked before a single restored byte is trusted: a damaged or tampered file fails loudly.
 */
export const MAGIC = Buffer.from("MZBK1\n");
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER = MAGIC.length + IV_LEN;

/** 32 bytes as 64 hex characters or as base64. Anything else is refused, so a typo cannot silently weaken the encryption. */
export function parseKey(raw: string | undefined): Buffer {
  const v = (raw ?? "").trim();
  if (/^[0-9a-fA-F]{64}$/.test(v)) return Buffer.from(v, "hex");
  if (/^[A-Za-z0-9+/]{43}=?$/.test(v)) {
    const b = Buffer.from(v, "base64");
    if (b.length === 32) return b;
  }
  throw new Error("BACKUP_ENCRYPTION_KEY must be 32 random bytes as 64 hex characters or base64 (generate one with: openssl rand -hex 32)");
}

export async function encryptFile(inPath: string, outPath: string, key: Buffer): Promise<void> {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const out = fs.createWriteStream(outPath, { mode: 0o600 });
  out.write(Buffer.concat([MAGIC, iv]));
  await pipeline(fs.createReadStream(inPath), cipher, out, { end: false });
  await new Promise<void>((res, rej) => out.end(cipher.getAuthTag(), (e?: Error | null) => (e ? rej(e) : res())));
}

/** Writes the decrypted file only if the authentication tag checks out; otherwise removes it and throws. */
export async function decryptFile(inPath: string, outPath: string, key: Buffer): Promise<void> {
  const size = fs.statSync(inPath).size;
  if (size < HEADER + TAG_LEN) throw new Error("Backup file is too short to be valid");
  const fd = fs.openSync(inPath, "r");
  const head = Buffer.alloc(HEADER);
  const tag = Buffer.alloc(TAG_LEN);
  try {
    fs.readSync(fd, head, 0, HEADER, 0);
    fs.readSync(fd, tag, 0, TAG_LEN, size - TAG_LEN);
  } finally {
    fs.closeSync(fd);
  }
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Not a Maziwa backup file (wrong header)");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, head.subarray(MAGIC.length));
  decipher.setAuthTag(tag);
  try {
    await pipeline(fs.createReadStream(inPath, { start: HEADER, end: size - TAG_LEN - 1 }), decipher, fs.createWriteStream(outPath, { mode: 0o600 }));
  } catch (e) {
    fs.rmSync(outPath, { force: true });
    throw new Error(`Backup could not be decrypted: wrong key or damaged file (${(e as Error).message})`);
  }
}

export async function sha256File(p: string): Promise<string> {
  const h = crypto.createHash("sha256");
  await pipeline(fs.createReadStream(p), h);
  return h.digest("hex");
}
