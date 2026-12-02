import { describe, expect, it } from "vitest";
import { pgEnv } from "./pgenv";

describe("pgEnv", () => {
  it("splits a normal URL and decodes the password", () => {
    expect(pgEnv("postgresql://maziwa:p%40ss%2Fw@db.example.com:5432/maziwa?sslmode=require")).toEqual({ PGHOST: "db.example.com", PGPORT: "5432", PGUSER: "maziwa", PGPASSWORD: "p@ss/w", PGDATABASE: "maziwa", PGSSLMODE: "require" });
  });
  it("supports a socket host given as a query parameter", () => {
    expect(pgEnv("postgresql:///app?host=/tmp&port=5433&user=postgres")).toMatchObject({ PGHOST: "/tmp", PGPORT: "5433", PGUSER: "postgres", PGDATABASE: "app" });
  });
  it("refuses other schemes", () => {
    expect(() => pgEnv("mysql://x/y")).toThrow();
  });
});
