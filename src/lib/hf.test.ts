import { describe, expect, it } from "vitest";
import { hfUrl, isHFRepoID } from "./hf";

describe("isHFRepoID", () => {
  it("accepts owner/repo", () => {
    expect(isHFRepoID("meta-llama/Llama-3.1-8B")).toBe(true);
    expect(isHFRepoID("a/b")).toBe(true);
    expect(isHFRepoID("org_1/model.v2")).toBe(true);
  });

  it.each([
    "a",
    "meta-llama",
    "a/b/c",
    "a/../b",
    "a b/c",
    "javascript:x/y",
    "",
    "/b",
    "a/",
    "..",
    "a/..",
    "../b",
    "./b",
    "a/.",
    "a/.b..c",
    "-a/b",
    "a/-b",
    "a/b?x=1",
    `${"x".repeat(97)}/b`,
    `a/${"x".repeat(97)}`,
  ])("rejects %j", (s) => {
    expect(isHFRepoID(s)).toBe(false);
  });

  it("rejects undefined", () => {
    expect(isHFRepoID(undefined)).toBe(false);
  });

  it("accepts parts up to 96 characters", () => {
    expect(isHFRepoID(`${"x".repeat(96)}/${"y".repeat(96)}`)).toBe(true);
  });
});

describe("hfUrl", () => {
  it("builds the Hugging Face URL", () => {
    expect(hfUrl("meta-llama/Llama-3.1-8B")).toBe("https://huggingface.co/meta-llama/Llama-3.1-8B");
  });

  it("returns null for an invalid repo", () => {
    expect(hfUrl("a/../b")).toBeNull();
    expect(hfUrl("javascript:x/y")).toBeNull();
    expect(hfUrl("")).toBeNull();
    expect(hfUrl(undefined)).toBeNull();
  });
});
