import { describe, expect, it } from "vitest";
import { escapeHtml } from "./escape";
import { isSafeHandle, isSafeModelId, isSafeRepoId, isSafeSlug } from "./safe";

describe("escapeHtml", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`& < > " '`)).toBe("&amp; &lt; &gt; &quot; &#39;");
  });
  it("escapes ampersands first so entities are not double-decoded", () => {
    expect(escapeHtml("&lt;")).toBe("&amp;lt;");
  });
  it("leaves plain text alone", () => {
    expect(escapeHtml("Contract review, v2")).toBe("Contract review, v2");
  });
});

describe("isSafeSlug", () => {
  it("accepts lowercase letters, digits and inner hyphens", () => {
    for (const s of ["a", "ok-slug", "0day", "a".repeat(63)]) expect(isSafeSlug(s)).toBe(true);
  });
  it("rejects everything else", () => {
    for (const s of ["", "-a", "A", "a_b", "a/b", "../x", "a b", "a.b", "a".repeat(64), "a\n"]) expect(isSafeSlug(s)).toBe(false);
  });
});

describe("isSafeHandle", () => {
  it("matches the marketplace handle shape", () => {
    for (const s of ["kim", "a_b9", "k".repeat(30)]) expect(isSafeHandle(s)).toBe(true);
    for (const s of ["Kim", "ab", "1abc", "x/y", "a-b", "k".repeat(31), "kim\n"]) expect(isSafeHandle(s)).toBe(false);
  });
});

describe("isSafeModelId", () => {
  it("accepts single and multi-segment ids", () => {
    for (const s of ["gpt-5.1", "org/model.v2", "a/b/c", "x_y"]) expect(isSafeModelId(s)).toBe(true);
  });
  it("rejects odd characters, empty segments and dot segments", () => {
    for (const s of ["", "a:b", "a@b", "a b", "a//b", "/a", "a/", ".", "..", "../etc", "a/../b", "a/./b", "a\\b"]) {
      expect(isSafeModelId(s)).toBe(false);
    }
  });
});

describe("isSafeRepoId", () => {
  it("needs exactly owner/repo with safe parts", () => {
    expect(isSafeRepoId("meta-llama/Llama-3.1-8B")).toBe(true);
    for (const s of ["bad repo/x", "a/b/c", "solo", "../x", "a/..", "./x", "a/."]) expect(isSafeRepoId(s)).toBe(false);
  });
});
