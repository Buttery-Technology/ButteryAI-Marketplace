import { describe, expect, it } from "vitest";
import { formatCount, formatDay, formatTokens } from "./facts";

describe("formatCount", () => {
  it("groups thousands", () => {
    expect(formatCount(1234567)).toBe("1,234,567");
    expect(formatCount(0)).toBe("0");
  });
});

describe("formatTokens", () => {
  it("adds the unit", () => {
    expect(formatTokens(400000)).toBe("400,000 tokens");
    expect(formatTokens(1)).toBe("1 token");
  });
});

describe("formatDay", () => {
  it("formats an ISO date in UTC", () => {
    expect(formatDay("2026-12-22T23:30:00Z")).toBe("Dec 22, 2026");
  });

  it("returns an empty string for an unparseable date", () => {
    expect(formatDay("nope")).toBe("");
  });
});
