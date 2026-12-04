import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./headers";

const get = (hs: ReturnType<typeof securityHeaders>, key: string) => hs.find((h) => h.key === key)?.value;

describe("security headers", () => {
  const prod = securityHeaders(true);

  it("sends every protective header in production", () => {
    for (const k of ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy", "Strict-Transport-Security"]) {
      expect(get(prod, k), k).toBeTruthy();
    }
    expect(get(prod, "X-Frame-Options")).toBe("DENY");
    expect(get(prod, "X-Content-Type-Options")).toBe("nosniff");
    expect(get(prod, "Strict-Transport-Security")).toMatch(/max-age=\d{8,}/);
  });

  it("forbids framing, plugins and foreign form targets", () => {
    const csp = contentSecurityPolicy(true);
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "default-src 'self'", "upgrade-insecure-requests"]) expect(csp).toContain(d);
  });

  it("allows no wildcard, no plain http and no eval in production", () => {
    const csp = contentSecurityPolicy(true);
    expect(csp).not.toMatch(/(^|\s)\*(\s|;|$)/);
    expect(csp).not.toContain("http:");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("only names Google Fonts as an outside host", () => {
    const hosts = contentSecurityPolicy(true).match(/https:\/\/[a-z.]+/g) ?? [];
    expect([...new Set(hosts)].sort()).toEqual(["https://fonts.googleapis.com", "https://fonts.gstatic.com"]);
  });

  it("relaxes only what development needs, and does not pin HTTPS on localhost", () => {
    const dev = securityHeaders(false);
    expect(get(dev, "Content-Security-Policy")).toContain("unsafe-eval");
    expect(get(dev, "Content-Security-Policy")).not.toContain("upgrade-insecure-requests");
    expect(get(dev, "Strict-Transport-Security")).toBeUndefined();
    expect(get(dev, "X-Frame-Options")).toBe("DENY");
  });
});
