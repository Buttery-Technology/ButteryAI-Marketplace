import { describe, expect, it } from "vitest";
import { validateHandle } from "./handle";

const RESERVED = [
  "admin",
  "staff",
  "buttery",
  "butteryai",
  "marketplace",
  "me",
  "api",
  "support",
  "report",
  "system",
  "models",
  "hf",
  "www",
  "server",
];

describe("validateHandle", () => {
  it.each(["kim_01", "buttery_team", "abc", "a".repeat(30), "k_1"])("accepts %s", (h) => {
    expect(validateHandle(h)).toBeNull();
  });

  it.each(["Kim", "ab", "a", "a".repeat(31), "1abc", "a-b", "_abc", "kim 1", "kim.1", "", "kímmy"])(
    "rejects %j",
    (h) => {
      expect(validateHandle(h)).toBeTruthy();
    },
  );

  it.each(RESERVED.filter((h) => h.length >= 3))("rejects the reserved handle %s", (h) => {
    expect(validateHandle(h)).toMatch(/reserved/i);
  });

  it.each(RESERVED.filter((h) => h.length < 3))("rejects the short reserved handle %s", (h) => {
    expect(validateHandle(h)).toBeTruthy();
  });
});
