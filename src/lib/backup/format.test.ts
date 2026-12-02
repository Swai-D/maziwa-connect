import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { decryptFile, encryptFile, parseKey, sha256File } from "./format";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mzbk-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const key = crypto.randomBytes(32);

describe("key", () => {
  it("accepts 64 hex or 32-byte base64", () => {
    expect(parseKey(key.toString("hex")).equals(key)).toBe(true);
    expect(parseKey(key.toString("base64")).equals(key)).toBe(true);
  });
  it("refuses anything else", () => {
    expect(() => parseKey("short")).toThrow();
    expect(() => parseKey(undefined)).toThrow();
    expect(() => parseKey("zz".repeat(32))).toThrow();
  });
});

describe("encrypt / decrypt", () => {
  const plain = path.join(dir, "plain.bin");
  const enc = path.join(dir, "plain.enc");
  const data = crypto.randomBytes(300_000);
  fs.writeFileSync(plain, data);

  it("round-trips and hides the content", async () => {
    await encryptFile(plain, enc, key);
    expect(fs.readFileSync(enc).includes(data.subarray(1000, 1032))).toBe(false);
    const out = path.join(dir, "out.bin");
    await decryptFile(enc, out, key);
    expect(fs.readFileSync(out).equals(data)).toBe(true);
  });
  it("two encryptions of the same file differ (fresh IV)", async () => {
    const enc2 = path.join(dir, "again.enc");
    await encryptFile(plain, enc2, key);
    expect(fs.readFileSync(enc2).equals(fs.readFileSync(enc))).toBe(false);
  });
  it("fails with the wrong key and leaves no output", async () => {
    const out = path.join(dir, "wrongkey.bin");
    await expect(decryptFile(enc, out, crypto.randomBytes(32))).rejects.toThrow(/wrong key or damaged/);
    expect(fs.existsSync(out)).toBe(false);
  });
  it("detects a single flipped byte", async () => {
    const bad = path.join(dir, "bad.enc");
    const b = fs.readFileSync(enc);
    b[5000] ^= 1;
    fs.writeFileSync(bad, b);
    const out = path.join(dir, "bad.bin");
    await expect(decryptFile(bad, out, key)).rejects.toThrow();
    expect(fs.existsSync(out)).toBe(false);
  });
  it("rejects a file that is not a backup", async () => {
    const junk = path.join(dir, "junk");
    fs.writeFileSync(junk, Buffer.alloc(100, 1));
    await expect(decryptFile(junk, path.join(dir, "j.out"), key)).rejects.toThrow(/header/);
  });
  it("checksums match a known value", async () => {
    const f = path.join(dir, "abc");
    fs.writeFileSync(f, "abc");
    expect(await sha256File(f)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
