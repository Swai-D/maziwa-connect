import { describe, expect, it } from "vitest";
import { detectIntent } from "./intents";

describe("detectIntent", () => {
  it.each([
    ["How much milk did we get today?", "today"],
    ["Maziwa ya leo ni kiasi gani?", "today"],
    ["litres this week", "week"],
    ["deliveries waiting for approval", "pending"],
    ["Nini kinasubiri idhini?", "pending"],
    ["how much is unpaid", "payments"],
    ["malipo ya benki", "payments"],
    ["grade mix", "grades"],
    ["madaraja ya ubora", "grades"],
    ["who are the top farmers", "farmers"],
    ["wakulima bora", "farmers"],
    ["tell me a joke", "help"],
    ["", "help"],
  ])("%s -> %s", (q, want) => expect(detectIntent(q)).toBe(want));
  it("copes with non-text input", () => {
    expect(detectIntent(undefined)).toBe("help");
    expect(detectIntent(42)).toBe("help");
  });
});
