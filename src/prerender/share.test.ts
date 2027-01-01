import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/categories";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const dir = resolve(process.cwd(), "public/share");

describe("share images", () => {
  for (const name of ["default", ...CATEGORIES]) {
    it(`${name}.png is a 1200 by 630 PNG`, () => {
      const bytes = readFileSync(resolve(dir, `${name}.png`));
      expect([...bytes.subarray(0, 8)]).toEqual(SIGNATURE);
      expect(bytes.subarray(12, 16).toString("latin1")).toBe("IHDR");
      expect(bytes.readUInt32BE(16)).toBe(1200);
      expect(bytes.readUInt32BE(20)).toBe(630);
    });
  }
});
