import { describe, expect, it } from "vitest";
import { bucketLitres, lastDays } from "./figures-core";

describe("dashboard figures", () => {
  it("lists the last 7 East Africa days, oldest first", () => {
    expect(lastDays(7, new Date("2026-12-08T10:00:00Z"))).toEqual(["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"]);
    expect(lastDays(1, new Date("2026-12-31T22:00:00Z"))).toEqual(["2027-01-01"]); // already tomorrow in Dar es Salaam
  });
  it("adds litres per day, keeps empty days at zero and ignores other days", () => {
    const days = lastDays(3, new Date("2026-12-08T10:00:00Z"));
    const out = bucketLitres(
      [
        { createdAt: new Date("2026-12-08T05:00:00Z"), litres: 20.1 },
        { createdAt: new Date("2026-12-08T09:00:00Z"), litres: 20.2 },
        { createdAt: new Date("2026-12-06T05:00:00Z"), litres: 10 },
        { createdAt: new Date("2026-11-01T05:00:00Z"), litres: 99 },
      ],
      days,
    );
    expect(out).toEqual([{ day: "2026-12-06", litres: 10 }, { day: "2026-12-07", litres: 0 }, { day: "2026-12-08", litres: 40.3 }]);
  });
});
