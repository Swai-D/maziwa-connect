import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

const h = (xff?: string) => ({ get: (n: string) => (n.toLowerCase() === "x-forwarded-for" ? (xff ?? null) : null) });

describe("clientIp", () => {
  it("takes the address our own proxy added, counted from the right", () => {
    expect(clientIp(h("203.0.113.9"), {})).toBe("203.0.113.9");
    expect(clientIp(h("198.51.100.7, 203.0.113.9"), {})).toBe("203.0.113.9");
  });
  it("ignores whatever the visitor wrote at the front of the list", () => {
    const real = "203.0.113.9";
    for (const forged of ["1.1.1.1", "8.8.8.8, 9.9.9.9", "::1", "not-an-ip, 4.4.4.4"]) expect(clientIp(h(`${forged}, ${real}`), {})).toBe(real);
  });
  it("counts several trusted proxies when told to", () => {
    expect(clientIp(h("evil, 198.51.100.7, 203.0.113.9"), { TRUSTED_PROXY_HOPS: "2" })).toBe("198.51.100.7");
    expect(clientIp(h("203.0.113.9"), { TRUSTED_PROXY_HOPS: "2" })).toBe("unknown");
  });
  it("trusts nothing when set to 0, and says unknown when there is no usable header", () => {
    expect(clientIp(h("203.0.113.9"), { TRUSTED_PROXY_HOPS: "0" })).toBe("unknown");
    expect(clientIp(h(), {})).toBe("unknown");
    expect(clientIp(h(""), {})).toBe("unknown");
    expect(clientIp(h("garbage"), {})).toBe("unknown");
    expect(clientIp(h("203.0.113.9"), { TRUSTED_PROXY_HOPS: "abc" })).toBe("unknown");
  });
  it("accepts IPv6 and refuses oversized or injected values", () => {
    expect(clientIp(h("2001:db8::1"), {})).toBe("2001:db8::1");
    expect(clientIp(h("1.2.3.4\nX-Evil: 1"), {})).toBe("unknown");
    expect(clientIp(h("a".repeat(500)), {})).toBe("unknown");
  });
});
