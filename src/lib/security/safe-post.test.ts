import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BlockedAddressError, safePostJson } from "./safe-post";
import type { Resolver } from "./ssrf";

let server: http.Server;
let port: number;
const seen: { host?: string; method?: string; body: string; sig?: string }[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push({ host: req.headers.host, method: req.method, body, sig: req.headers["x-agrismart-signature"] as string | undefined });
      if (req.url === "/redirect") { res.writeHead(302, { Location: "http://127.0.0.1:1/elsewhere" }); return res.end(); }
      if (req.url === "/slow") return; // never answers
      res.writeHead(req.url === "/fail" ? 500 : 200).end("ok");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }));

const to = (addr: string): Resolver => async () => [{ address: addr, family: 4 }];
const base = { headers: { "Content-Type": "application/json", "X-Agrismart-Signature": "t=1,v1=abc" }, body: JSON.stringify({ hello: "bank" }) };

describe("safePostJson", () => {
  it("sends the body and headers, and reports the answer", async () => {
    const r = await safePostJson(`http://127.0.0.1:${port}/hook`, { ...base, allowLocal: true });
    expect(r).toEqual({ status: 200, ok: true });
    const last = seen[seen.length - 1];
    expect(last).toMatchObject({ method: "POST", body: base.body, sig: "t=1,v1=abc" });
    expect((await safePostJson(`http://127.0.0.1:${port}/fail`, { ...base, allowLocal: true })).ok).toBe(false);
  });

  it("connects to the address it checked, whatever the name says, and sends the name as Host", async () => {
    await safePostJson(`http://bank.test:${port}/pinned`, { ...base, allowLocal: true, resolver: to("127.0.0.1") });
    expect(seen[seen.length - 1].host).toBe(`bank.test:${port}`); // reached our local server although "bank.test" is not a real name
  });

  it("never follows a redirect", async () => {
    const r = await safePostJson(`http://127.0.0.1:${port}/redirect`, { ...base, allowLocal: true });
    expect(r).toEqual({ status: 302, ok: false });
  });

  it("refuses plain http and internal addresses when local access is not allowed (production)", async () => {
    await expect(safePostJson(`http://127.0.0.1:${port}/x`, base)).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(safePostJson("https://169.254.169.254/latest/meta-data", base)).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(safePostJson("https://localhost/x", base)).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(safePostJson("https://internal.example/x", { ...base, resolver: to("10.0.0.5") })).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(safePostJson("https://rebind.example/x", { ...base, resolver: async () => [{ address: "8.8.8.8", family: 4 }, { address: "192.168.1.1", family: 4 }] })).rejects.toBeInstanceOf(BlockedAddressError);
  });

  it("gives up on a server that never answers", async () => {
    await expect(safePostJson(`http://127.0.0.1:${port}/slow`, { ...base, allowLocal: true, timeoutMs: 300 })).rejects.toMatchObject({ name: "AbortError" });
  });
});

const hasOpenssl = (() => { try { execFileSync("openssl", ["version"], { stdio: "ignore" }); return true; } catch { return false; } })();

describe.skipIf(!hasOpenssl)("safePostJson over https", () => {
  let tls: https.Server;
  let tlsPort: number;
  let cert = "";

  beforeAll(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agrismart-tls-"));
    const key = path.join(dir, "k.pem");
    const crt = path.join(dir, "c.pem");
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "2", "-subj", "/CN=bank.test", "-addext", "subjectAltName=DNS:bank.test"], { stdio: "ignore" });
    cert = fs.readFileSync(crt, "utf8");
    tls = https.createServer({ key: fs.readFileSync(key), cert }, (req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => { seen.push({ host: req.headers.host, method: req.method, body }); res.writeHead(200).end("ok"); });
    });
    await new Promise<void>((r) => tls.listen(0, "127.0.0.1", r));
    tlsPort = (tls.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => { tls.closeAllConnections(); tls.close(() => r()); }));

  it("reaches the pinned address and checks the certificate against the name", async () => {
    const r = await safePostJson(`https://bank.test:${tlsPort}/hook`, { ...base, allowLocal: true, resolver: to("127.0.0.1"), ca: cert });
    expect(r).toEqual({ status: 200, ok: true });
    expect(seen[seen.length - 1].host).toBe(`bank.test:${tlsPort}`);
  });

  it("refuses a certificate that does not belong to the name", async () => {
    await expect(safePostJson(`https://other.test:${tlsPort}/hook`, { ...base, allowLocal: true, resolver: to("127.0.0.1"), ca: cert })).rejects.toThrow();
  });
});
