import { describe, expect, it } from "vitest";
import { seedBlocked } from "./seed-guard";

describe("seed guard", () => {
  it("allows a normal development run", () => {
    expect(seedBlocked({})).toBeNull();
    expect(seedBlocked({ NODE_ENV: "development" })).toBeNull();
    expect(seedBlocked({ RAILWAY_ENVIRONMENT_NAME: "staging" })).toBeNull();
  });
  it("blocks production unless the override is exactly right", () => {
    expect(seedBlocked({ NODE_ENV: "production" })).toMatch(/Refusing/);
    expect(seedBlocked({ RAILWAY_ENVIRONMENT_NAME: "production" })).toMatch(/Refusing/);
    expect(seedBlocked({ NODE_ENV: "production", SEED_ALLOW_PRODUCTION: "true" })).toMatch(/Refusing/);
    expect(seedBlocked({ NODE_ENV: "production", SEED_ALLOW_PRODUCTION: "yes-i-understand" })).toBeNull();
  });
});
