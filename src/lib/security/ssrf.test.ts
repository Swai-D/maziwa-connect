import { describe, expect, it } from "vitest";
import { hostLooksInternal, isPublicIp, resolvePublic, type Resolver } from "./ssrf";

describe("isPublicIp", () => {
  it("accepts ordinary public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "41.59.10.20", "172.32.0.1", "172.15.255.255", "100.63.255.255", "2606:4700:4700::1111", "2a00:1450:4009:81f::200e"]) expect(isPublicIp(ip), ip).toBe(true);
  });
  it("refuses private, loopback, link-local, shared, test, multicast and reserved IPv4", () => {
    for (const ip of ["0.0.0.0", "10.0.0.1", "10.255.255.255", "127.0.0.1", "127.8.8.8", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "100.64.0.1", "100.127.255.255", "192.0.2.5", "198.51.100.9", "203.0.113.9", "198.18.0.1", "224.0.0.1", "240.0.0.1", "255.255.255.255"]) expect(isPublicIp(ip), ip).toBe(false);
  });
  it("refuses private and special IPv6, including IPv4 hidden inside it", () => {
    for (const ip of ["::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "2001:db8::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:169.254.169.254", "64:ff9b::a00:1"]) expect(isPublicIp(ip), ip).toBe(false);
  });
  it("refuses things that are not addresses", () => {
    for (const x of ["", "localhost", "example.com", "999.1.1.1", "8.8.8"]) expect(isPublicIp(x), x).toBe(false);
  });
});

describe("hostLooksInternal", () => {
  it("flags names that point inside a network", () => {
    for (const h of ["localhost", "db", "api.internal", "printer.local", "x.lan", "foo.localhost", "intranet", "127.0.0.1", "[::1]", "10.1.2.3", "169.254.169.254"]) expect(hostLooksInternal(h), h).toBe(true);
  });
  it("lets ordinary public names and addresses through", () => {
    for (const h of ["bank.co.tz", "hooks.example.com", "8.8.8.8", "2606:4700:4700::1111"]) expect(hostLooksInternal(h), h).toBe(false);
  });
});

describe("resolvePublic", () => {
  const fake = (addrs: string[]): Resolver => async () => addrs.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  it("returns the address when every answer is public", async () => {
    expect(await resolvePublic("bank.co.tz", fake(["41.59.10.20"]))).toEqual({ address: "41.59.10.20", family: 4 });
    expect(await resolvePublic("bank.co.tz", fake(["2606:4700:4700::1111"]))).toEqual({ address: "2606:4700:4700::1111", family: 6 });
  });
  it("refuses when any one of several answers is internal", async () => {
    expect(await resolvePublic("sneaky.example", fake(["41.59.10.20", "10.0.0.5"]))).toBeNull();
    expect(await resolvePublic("sneaky.example", fake(["169.254.169.254"]))).toBeNull();
  });
  it("refuses names that do not resolve or resolve to nothing", async () => {
    expect(await resolvePublic("gone.example", async () => { throw new Error("ENOTFOUND"); })).toBeNull();
    expect(await resolvePublic("empty.example", fake([]))).toBeNull();
  });
  it("judges an address typed in directly without asking DNS", async () => {
    const neverCalled: Resolver = async () => { throw new Error("should not be called"); };
    expect(await resolvePublic("8.8.8.8", neverCalled)).toEqual({ address: "8.8.8.8", family: 4 });
    expect(await resolvePublic("127.0.0.1", neverCalled)).toBeNull();
    expect(await resolvePublic("[::1]", neverCalled)).toBeNull();
  });
});
