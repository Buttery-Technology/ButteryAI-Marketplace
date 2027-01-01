import { expect, it } from "vitest";
import { buildCsp } from "./csp";

it("allows only self, the API origin and https images", () => {
  const csp = buildCsp("https://server.butteryai.com/api");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("connect-src 'self' https://server.butteryai.com");
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("img-src 'self' https: data:");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline/);
});
it("a relative api root adds nothing but self", () => {
  expect(buildCsp("/api")).toContain("connect-src 'self';");
});
