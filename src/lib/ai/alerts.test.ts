import { describe, expect, it } from "vitest";
import { buildWarningSms, parseAlertPhones } from "./alerts";

describe("warning SMS", () => {
  const items = [
    { name: "Asha M", drop: 0.62 },
    { name: "John K", drop: 0.5 },
    { name: "Neema L", drop: 0.41 },
    { name: "Omar S", drop: 0.33 },
    { name: "Zawadi P", drop: 0.31 },
  ];
  it("names the three biggest drops and counts the rest", () => {
    const en = buildWarningSms("en", items);
    expect(en).toContain("Asha M -62%");
    expect(en).toContain("Neema L -41%");
    expect(en).not.toContain("Omar S");
    expect(en).toContain("2");
  });
  it("has no 'more' text for three or fewer", () => {
    expect(buildWarningSms("en", items.slice(0, 2))).not.toMatch(/more/i);
  });
  it("is written in Swahili for Swahili shops and stays short", () => {
    const sw = buildWarningSms("sw", items);
    expect(sw).not.toBe(buildWarningSms("en", items));
    expect(sw.length).toBeLessThan(320);
  });
});

describe("alert phone numbers", () => {
  it("normalises, dedupes and reports bad numbers", () => {
    const r = parseAlertPhones("0712 345 678, +255712345678\n0655000111; 12345");
    expect(r.phones).toEqual(["255712345678", "255655000111"]);
    expect(r.invalid).toEqual(["12345"]);
  });
  it("empty input gives nothing", () => expect(parseAlertPhones("  ")).toEqual({ phones: [], invalid: [] }));
});
