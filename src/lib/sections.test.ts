import { describe, expect, it } from "vitest";
import type { ListingDetail } from "@/api/types";
import { bareDetail, fullDetail } from "@/pages/SystemDetail/detailFixtures";
import { listingDetail, listingVersion } from "@/test/fixtures";
import { buildSections, httpsHref, isHFRepo, parseVersionParam, type SectionId } from "./sections";

const ids = (d: ListingDetail) => buildSections(d).map((s) => s.id);
const visibleIds = (d: ListingDetail) =>
  buildSections(d)
    .filter((s) => s.visible)
    .map((s) => s.id);

const SPEC_ORDER: SectionId[] = [
  "what",
  "model",
  "configuration",
  "knowledge",
  "actions",
  "evals",
  "trainingData",
  "fineTune",
  "scores",
  "reviews",
  "discussion",
  "versions",
];

describe("buildSections", () => {
  it("a full detail yields every id, visible, in the spec order", () => {
    expect(ids(fullDetail())).toEqual(SPEC_ORDER);
    expect(visibleIds(fullDetail())).toEqual(SPEC_ORDER);
  });

  it("a bare detail hides the publisher sections but keeps what, model, scores, reviews, discussion", () => {
    expect(visibleIds(bareDetail())).toEqual(["what", "model", "scores", "reviews", "discussion"]);
    const hidden = buildSections(bareDetail())
      .filter((s) => !s.visible)
      .map((s) => s.id);
    expect(hidden).toEqual(["configuration", "knowledge", "actions", "evals", "trainingData", "fineTune", "versions"]);
  });

  it("what falls back to the summary when the body is empty", () => {
    const what = buildSections(bareDetail()).find((s) => s.id === "what");
    expect(what).toMatchObject({ title: "What it does", body: "", summary: "Reads contracts and flags risky clauses." });
  });

  it("model carries the first node, or none without a manifest", () => {
    expect(buildSections(fullDetail()).find((s) => s.id === "model")).toMatchObject({
      node: { provider: "anthropic", model: "claude-sonnet-4-5" },
    });
    expect(buildSections(bareDetail()).find((s) => s.id === "model")).toMatchObject({ visible: true, node: undefined });
  });

  it("fineTuned false with nothing else hides fine-tune", () => {
    const d = listingDetail({ version: listingVersion({ sections: { fineTune: { fineTuned: false } } }) });
    expect(buildSections(d).find((s) => s.id === "fineTune")?.visible).toBe(false);
  });

  it("knowledge with entries shows; whitespace-only notes and empty lists stay hidden", () => {
    const d = listingDetail({
      version: listingVersion({
        manifest: undefined,
        sections: { knowledge: [{ title: "Glossary", description: "Terms." }], configuration: { notes: "  " }, actions: [] },
      }),
    });
    const visible = visibleIds(d);
    expect(visible).toContain("knowledge");
    expect(visible).not.toContain("configuration");
    expect(visible).not.toContain("actions");
  });

  it("configuration shows for system instructions alone", () => {
    const d = listingDetail({ version: listingVersion({ sections: {} }) });
    expect(buildSections(d).find((s) => s.id === "configuration")).toMatchObject({
      visible: true,
      instructions: "Review the contract and list risky clauses.",
      notes: "",
    });
  });

  it("versions shows only when there is more than one version", () => {
    expect(visibleIds(listingDetail())).not.toContain("versions");
    expect(visibleIds(fullDetail())).toContain("versions");
  });
});

describe("httpsHref", () => {
  it("keeps https URLs only", () => {
    expect(httpsHref("https://example.com/a b")).toBe("https://example.com/a%20b");
    for (const bad of ["javascript:alert(1)", "http://example.com", "data:text/html,x", "//example.com", "mailto:a@b.c", "", undefined]) {
      expect(httpsHref(bad)).toBeNull();
    }
  });
});

describe("isHFRepo", () => {
  it("accepts owner/repo and rejects everything else", () => {
    expect(isHFRepo("meta-llama/Llama-3.1-8B")).toBe(true);
    for (const bad of ["meta-llama", "a/b/c", "../x", "a/..", "a/.b..c", "-a/b", "a b/c", "a/b?x=1", "", undefined]) {
      expect(isHFRepo(bad)).toBe(false);
    }
  });
});

describe("parseVersionParam", () => {
  it("accepts positive integers without leading zeros", () => {
    expect(parseVersionParam("3")).toBe(3);
    for (const bad of [null, "", "0", "-1", "03", "1.5", "abc", "1e3", "+2", "10000001"]) {
      expect(parseVersionParam(bad)).toBeNull();
    }
  });
});
