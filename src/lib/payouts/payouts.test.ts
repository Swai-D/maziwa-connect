import { constants, createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PROCESS_FIELDS, buildProcessBody, configProblem, normalizePem, readOutcome, resolvePayoutConfig, signRequest, stringToSign, transRefFor, walletFor, wholeAmount } from "./core";
import { processPayout, queryPayout } from "./selcom";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });

describe("wallets", () => {
  it("maps a number to its network by prefix", () => {
    expect(walletFor("255767265780")).toBe("MPESA");
    expect(walletFor("255712345678")).toBe("MIXXBYYAS");
    expect(walletFor("255682345678")).toBe("AIRTELMONEY");
    expect(walletFor("255622345678")).toBe("HALOPESA");
    expect(walletFor("255732345678")).toBe("TTCLPESA");
  });
  it("refuses numbers it cannot place instead of guessing", () => {
    expect(walletFor("255772345678")).toBeNull();
    expect(walletFor("0767265780")).toBeNull();
    expect(walletFor("255167265780")).toBeNull();
  });
  it("pays whole shillings only", () => {
    expect(wholeAmount("12345.50")).toBe(12346);
    expect(wholeAmount(0)).toBeNull();
    expect(wholeAmount("abc")).toBeNull();
  });
});

describe("signing", () => {
  const body = buildProcessBody({ transRef: "AGRabc123A1", wallet: "MPESA", phone: "255767265780", name: "Asha <b>Juma</b>", amount: 5000, deliveryNumber: "D-0001" });
  it("signs timestamp first, then the fields in the order listed", () => {
    expect(stringToSign("T", ["a", "b"], { b: 2, a: 1 })).toBe("timestamp=T&a=1&b=2");
  });
  it("produces a signature the public key verifies", () => {
    const now = new Date("2026-12-08T07:00:00.123Z");
    const h = signRequest({ apiKey: "KEY", privateKey, origin: "https://app.example.co.tz", fields: PROCESS_FIELDS, values: body, now });
    expect(h.timestamp).toBe("2026-12-08T07:00:00.123Z");
    expect(h["signed-fields"]).toBe(PROCESS_FIELDS.join(","));
    const v = createVerify("RSA-SHA256");
    v.update(stringToSign(h.timestamp, PROCESS_FIELDS, body));
    expect(v.verify({ key: publicKey, padding: constants.RSA_PKCS1_PADDING }, h.digest, "base64")).toBe(true);
  });
  it("any change to the body breaks the signature", () => {
    const h = signRequest({ apiKey: "K", privateKey, origin: "o", fields: PROCESS_FIELDS, values: body });
    const v = createVerify("RSA-SHA256");
    v.update(stringToSign(h.timestamp, PROCESS_FIELDS, { ...body, amount: 6000 }));
    expect(v.verify({ key: publicKey, padding: constants.RSA_PKCS1_PADDING }, h.digest, "base64")).toBe(false);
  });
  it("cleans the recipient name and gives every attempt a new transaction id", () => {
    expect(body.recipientName).toBe("Asha bJumab");
    expect(transRefFor("cmabc123", 1)).not.toBe(transRefFor("cmabc123", 2));
    expect(transRefFor("cm-ab_c", 1)).toMatch(/^[A-Za-z0-9]+$/);
  });
});

describe("reading Selcom's answer", () => {
  it("000 is paid, 111 and 927 are in progress, 999 is unknown, other codes fail", () => {
    expect(readOutcome({ resultcode: "000", result: "SUCCESS", data: { status: "COMPLETED", selcom_receipt: "R1" } })).toMatchObject({ state: "PAID", receipt: "R1" });
    expect(readOutcome({ resultcode: "111", result: "INPROGRESS", data: { status: "ACCEPTED" } }).state).toBe("PENDING");
    expect(readOutcome({ resultcode: "927" }).state).toBe("PENDING");
    expect(readOutcome({ resultcode: "999", result: "AMBIGUOUS" }).state).toBe("UNKNOWN");
    expect(readOutcome({ resultcode: "643", result: "FAIL", message: "Insufficient balance" })).toMatchObject({ state: "FAILED", reason: "Insufficient balance" });
  });
  it("reads the query shape (camelCase) too", () => {
    expect(readOutcome({ data: { status: "COMPLETED", selcomReceipt: "R9" } })).toMatchObject({ state: "PAID", receipt: "R9" });
    expect(readOutcome({ data: { status: "FAILED" } }).state).toBe("FAILED");
  });
  it("never calls something it does not understand a failure", () => {
    expect(readOutcome(null).state).toBe("UNKNOWN");
    expect(readOutcome({ weird: true }).state).toBe("UNKNOWN");
    expect(readOutcome("<html>").state).toBe("UNKNOWN");
  });
});

describe("settings", () => {
  it("is off until a mode is chosen, and settings beat the environment", () => {
    expect(resolvePayoutConfig({}, {}).mode).toBeNull();
    expect(configProblem(resolvePayoutConfig({}, {}))).toBe("off");
    expect(resolvePayoutConfig({ "payout.mode": "mock" }, { PAYOUT_MODE: "live" }).mode).toBe("mock");
    expect(resolvePayoutConfig({}, { PAYOUT_MODE: "nonsense" }).mode).toBeNull();
  });
  it("mock needs no keys; sandbox and live name the first thing missing", () => {
    expect(configProblem(resolvePayoutConfig({ "payout.mode": "mock" }, {}))).toBeNull();
    expect(configProblem(resolvePayoutConfig({ "payout.mode": "sandbox" }, {}))).toBe("apiKey");
    expect(configProblem(resolvePayoutConfig({ "payout.mode": "sandbox", "payout.apiKey": "k" }, {}))).toBe("privateKey");
    expect(configProblem(resolvePayoutConfig({ "payout.mode": "sandbox", "payout.apiKey": "k", "payout.privateKey": privateKey }, {}))).toBe("origin");
    expect(configProblem(resolvePayoutConfig({ "payout.mode": "sandbox", "payout.apiKey": "k", "payout.privateKey": privateKey, "payout.origin": "https://x.tz" }, {}))).toBeNull();
  });
  it("uses the sandbox address unless live, and rebuilds a flattened key", () => {
    expect(resolvePayoutConfig({ "payout.mode": "sandbox" }, {}).baseUrl).toBe("https://sandbox.selcom.business");
    expect(resolvePayoutConfig({ "payout.mode": "live" }, {}).baseUrl).toBe("https://api.selcom.business/v1");
    const flat = privateKey.replace(/\n/g, "\\n");
    expect(normalizePem(flat)).toBe(normalizePem(privateKey));
    expect(() => signRequest({ apiKey: "k", privateKey: normalizePem(flat)!, origin: "o", fields: ["a"], values: { a: 1 } })).not.toThrow();
  });
});

describe("mock mode", () => {
  const cfg = resolvePayoutConfig({ "payout.mode": "mock" }, {});
  const body = (phone: string) => buildProcessBody({ transRef: "AGRx1A1", wallet: "MPESA", phone, name: "A", amount: 1000, deliveryNumber: "D" });
  it("pays an ordinary number", async () => {
    expect(await processPayout(cfg, body("255767265780"))).toMatchObject({ state: "PAID" });
  });
  it("fails numbers ending in 00 and holds numbers ending in 99 until asked again", async () => {
    expect((await processPayout(cfg, body("255767265700"))).state).toBe("FAILED");
    expect((await processPayout(cfg, body("255767265799"))).state).toBe("PENDING");
    expect((await queryPayout(cfg, "AGRx1A1", "255767265799")).state).toBe("PAID");
  });
});
