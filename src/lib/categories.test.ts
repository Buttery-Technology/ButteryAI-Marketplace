import { describe, expect, it } from "vitest";
import { CATEGORIES, categoryLabel, specialistForCategory } from "./categories";

describe("categories", () => {
  it("are unique kebab slugs within the contract limit", () => {
    expect(new Set(CATEGORIES).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) expect(c).toMatch(/^[a-z][a-z0-9-]{0,29}$/);
  });
  it("labels", () => {
    expect(categoryLabel("contracts")).toBe("Contracts");
    expect(categoryLabel("data-science")).toBe("Data science");
  });
  it("maps to a specialist deterministically", () => {
    expect(specialistForCategory(["writing", "finance"], "x")).toBe("Finance");
    expect(specialistForCategory([], "same-seed")).toBe(specialistForCategory([], "same-seed"));
    expect(["Contracts", "Support", "Research", "Finance", "Sales"]).toContain(specialistForCategory(["coding"], "abc"));
  });
});
