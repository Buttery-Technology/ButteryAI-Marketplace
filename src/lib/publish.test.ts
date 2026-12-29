import { describe, expect, it } from "vitest";
import type { ImportResponse } from "@/api/types";
import { listingDetail, listingVersion, manifest } from "@/test/fixtures";
import { draftToRequest, emptyDraft, importToDraft, listingToDraft, slugify, validateDraft, type Draft } from "./publish";

const FREE = { model: "free", amount: 0, currency: "USD" };

const base = (over: Partial<Draft> = {}): Draft => ({ ...emptyDraft(), title: "t", summary: "s", ...over });

describe("draftToRequest", () => {
  it("sends Free and omits empty sections", () => {
    const d: Draft = {
      ...emptyDraft(),
      title: "Code reviewer",
      slug: "code-reviewer",
      summary: "Reviews diffs.",
      categories: ["coding"],
      node: { name: "Code reviewer", description: "", provider: "anthropic", model: "m1", systemInstructions: "Review." },
    };
    const r = draftToRequest(d, "create");
    expect(r.price).toEqual(FREE);
    expect(r.slug).toBe("code-reviewer");
    expect(r.sections).toBeUndefined();
    expect(r.manifest).toEqual({
      manifestVersion: 1,
      nodes: [{ name: "Code reviewer", provider: "anthropic", model: "m1", systemInstructions: "Review." }],
    });
  });

  it("always sends body and categories and nothing else for a bare draft", () => {
    expect(draftToRequest(base(), "create")).toEqual({ title: "t", summary: "s", body: "", categories: [], price: FREE });
  });

  it("omits a blank slug so the server derives one", () => {
    expect(draftToRequest(base({ slug: "  " }), "create")).not.toHaveProperty("slug");
  });

  it("omits the slug in edit mode", () => {
    expect(draftToRequest(base({ slug: "code-reviewer" }), "edit")).not.toHaveProperty("slug");
  });

  it("trims text and drops duplicate categories", () => {
    const r = draftToRequest(base({ title: "  Name ", summary: " Sum ", body: "\n# Hi\n", categories: ["coding", "coding", "data"] }), "create");
    expect(r).toMatchObject({ title: "Name", summary: "Sum", body: "# Hi", categories: ["coding", "data"] });
  });

  it("names the node after the listing when the node name is blank", () => {
    const d = base({ title: "Reviewer", node: { ...emptyDraft().node, provider: "openai", model: "gpt-5" } });
    expect(draftToRequest(d, "create").manifest?.nodes[0]).toEqual({ name: "Reviewer", provider: "openai", model: "gpt-5" });
  });

  it("keeps imported features and categories on the node", () => {
    const d = base({ node: { ...emptyDraft().node, name: "n", provider: "openai", model: "m", features: ["text"], categories: ["contracts"] } });
    expect(draftToRequest(d, "create").manifest?.nodes[0]).toEqual({
      name: "n",
      provider: "openai",
      model: "m",
      features: ["text"],
      categories: ["contracts"],
    });
  });

  it("sends no manifest when the node is untouched", () => {
    expect(draftToRequest(base(), "create").manifest).toBeUndefined();
  });

  it("builds sections and skips blank entries and fields", () => {
    const d = base({
      configurationNotes: " Use with care. ",
      knowledge: [
        { title: "Docs", description: "", url: "https://example.com/docs" },
        { title: " ", description: " ", url: "" },
      ],
      actions: [{ name: "Summarize", description: "Short summary." }],
      evals: [{ name: "Suite", description: "", result: " 9/10 " }],
      trainingData: { description: "", sources: [{ name: "Corpus", license: "", url: "" }] },
    });
    expect(draftToRequest(d, "create").sections).toEqual({
      configuration: { notes: "Use with care." },
      knowledge: [{ title: "Docs", description: "", url: "https://example.com/docs" }],
      actions: [{ name: "Summarize", description: "Short summary." }],
      evals: [{ name: "Suite", description: "", result: "9/10" }],
      trainingData: { description: "", sources: [{ name: "Corpus" }] },
    });
  });

  it("sends empty sections in edit mode so a cleared section is cleared", () => {
    expect(draftToRequest(base(), "edit").sections).toEqual({});
  });

  it("sends only fineTuned false when the publisher answered No", () => {
    const d = base({ fineTune: { ...emptyDraft().fineTune, fineTuned: false, baseSource: "hf", baseHfRepo: "a/b", weightsShared: true, weightsHfRepo: "a/c" } });
    expect(draftToRequest(d, "create").sections).toEqual({ fineTune: { fineTuned: false } });
  });

  it("omits fineTune when the publisher never answered", () => {
    expect(draftToRequest(base(), "edit").sections).not.toHaveProperty("fineTune");
  });

  it("sends weights only when shared and keeps an HF repo id", () => {
    const d = base({
      fineTune: { ...emptyDraft().fineTune, fineTuned: true, baseSource: "hf", baseHfRepo: "meta-llama/Llama-3.1-8B", relation: "adapter", weightsShared: false },
    });
    const ft = draftToRequest(d, "create").sections?.fineTune;
    expect(ft).toMatchObject({ fineTuned: true, baseModel: { source: "hf", hfRepo: "meta-llama/Llama-3.1-8B" }, relation: "adapter" });
    expect(ft?.weights).toBeUndefined();
  });

  it("sends shared weights as shared and repo only, never licence or gated", () => {
    const d = base({
      fineTune: {
        ...emptyDraft().fineTune,
        fineTuned: true,
        baseSource: "catalog",
        baseProvider: "openai",
        baseModelId: "gpt-5",
        weightsShared: true,
        weightsHfRepo: "kim/reviewer-ft",
        weightsLicense: "mit",
        weightsGated: true,
      },
    });
    expect(draftToRequest(d, "create").sections?.fineTune).toEqual({
      fineTuned: true,
      baseModel: { source: "catalog", provider: "openai", modelId: "gpt-5" },
      weights: { shared: true, hfRepo: "kim/reviewer-ft" },
    });
  });

  it("sends a changelog only when written", () => {
    expect(draftToRequest(base({ changelog: " " }), "edit")).not.toHaveProperty("changelog");
    expect(draftToRequest(base({ changelog: "Tighter prompt." }), "edit").changelog).toBe("Tighter prompt.");
    expect(draftToRequest(base({ changelog: " " }), "create")).not.toHaveProperty("changelog");
    expect(draftToRequest(base({ changelog: " First version. " }), "create").changelog).toBe("First version.");
  });
});

describe("validateDraft", () => {
  it("accepts a minimal draft", () => {
    expect(validateDraft(base(), "create")).toEqual({});
  });

  it("requires a name and a summary", () => {
    const e = validateDraft(emptyDraft(), "create");
    expect(e.title).toBeTruthy();
    expect(e.summary).toBeTruthy();
  });

  it("flags limits and unsafe URLs", () => {
    const d: Draft = {
      ...emptyDraft(),
      title: "x".repeat(81),
      summary: "y".repeat(201),
      categories: ["Bad Cat", "a", "b", "c", "d", "e"],
      knowledge: [{ title: "k", description: "d", url: "http://insecure.test" }],
    };
    const e = validateDraft(d, "create");
    expect(e.title).toBeTruthy();
    expect(e.summary).toBeTruthy();
    expect(e.categories).toBeTruthy();
    expect(e["knowledge.0.url"]).toBeTruthy();
  });

  it("counts characters, not UTF-16 units", () => {
    expect(validateDraft(base({ title: "😀".repeat(80) }), "create").title).toBeUndefined();
    expect(validateDraft(base({ title: "😀".repeat(81) }), "create").title).toBeTruthy();
  });

  it("flags body, changelog and notes limits", () => {
    const e = validateDraft(base({ body: "b".repeat(20001), changelog: "c".repeat(501), configurationNotes: "n".repeat(4001) }), "edit");
    expect(e.body).toBeTruthy();
    expect(e.changelog).toBeTruthy();
    expect(e.configurationNotes).toBeTruthy();
  });

  it.each(["has space", "UPPER", "trailing-", "a".repeat(31)])("rejects category %s", (c) => {
    expect(validateDraft(base({ categories: [c] }), "create").categories).toBeTruthy();
  });

  it.each([
    "https://user@evil.test/x",
    "https://-bad.test",
    "https://ok.test/a b",
    "https://ok.test\\x",
    `https://ok.test/${"p".repeat(300)}`,
    "javascript:alert(1)",
  ])("rejects URL %s", (url) => {
    expect(validateDraft(base({ knowledge: [{ title: "k", description: "", url }] }), "create")["knowledge.0.url"]).toBeTruthy();
  });

  it("accepts an https URL with a path, query and fragment", () => {
    expect(validateDraft(base({ knowledge: [{ title: "k", description: "", url: "https://example.com/a?b=1#c" }] }), "create")).toEqual({});
  });

  it("flags list sizes, missing titles and field limits", () => {
    const many = Array.from({ length: 21 }, (_, i) => ({ name: `a${i}`, description: "" }));
    const e = validateDraft(
      base({
        actions: many,
        knowledge: [{ title: "", description: "d".repeat(501), url: "" }],
        evals: [{ name: "e".repeat(81), description: "", result: "r".repeat(201) }],
        trainingData: { description: "t".repeat(501), sources: [{ name: "", license: "l".repeat(81), url: "ftp://x" }] },
      }),
      "create",
    );
    expect(e.actions).toBeTruthy();
    expect(e["knowledge.0.title"]).toBeTruthy();
    expect(e["knowledge.0.description"]).toBeTruthy();
    expect(e["evals.0.name"]).toBeTruthy();
    expect(e["evals.0.result"]).toBeTruthy();
    expect(e["trainingData.description"]).toBeTruthy();
    expect(e["trainingData.sources.0.name"]).toBeTruthy();
    expect(e["trainingData.sources.0.license"]).toBeTruthy();
    expect(e["trainingData.sources.0.url"]).toBeTruthy();
  });

  it("ignores a fully blank list entry", () => {
    expect(validateDraft(base({ knowledge: [{ title: "", description: "", url: "" }] }), "create")).toEqual({});
  });

  it("requires provider and model once the node is touched", () => {
    const e = validateDraft(base({ node: { ...emptyDraft().node, systemInstructions: "Do it." } }), "create");
    expect(e["node.provider"]).toBeTruthy();
    expect(e["node.model"]).toBeTruthy();
  });

  it("requires the node in edit mode when the listing has a manifest", () => {
    const e = validateDraft(base({ hasManifest: true }), "edit");
    expect(e["node.provider"]).toBeTruthy();
    expect(e["node.model"]).toBeTruthy();
  });

  it.each(["-bad", "has space", "m".repeat(121), "bad#char"])("rejects model id %s", (model) => {
    expect(validateDraft(base({ node: { ...emptyDraft().node, provider: "openai", model } }), "create")["node.model"]).toBeTruthy();
  });

  it("flags node name and description limits", () => {
    const e = validateDraft(base({ node: { ...emptyDraft().node, name: "n".repeat(81), description: "d".repeat(501), provider: "openai", model: "m" } }), "create");
    expect(e["node.name"]).toBeTruthy();
    expect(e["node.description"]).toBeTruthy();
  });

  it("counts instruction bytes, not characters", () => {
    const d: Draft = {
      ...emptyDraft(),
      title: "t",
      summary: "s",
      slug: "ok-slug",
      node: { ...emptyDraft().node, name: "n", provider: "openai", model: "m", systemInstructions: "é".repeat(8200) },
    };
    expect(validateDraft(d, "create")["node.systemInstructions"]).toBeTruthy();
    expect(validateDraft({ ...d, node: { ...d.node, systemInstructions: "é".repeat(8192) } }, "create")["node.systemInstructions"]).toBeUndefined();
  });

  it("rejects a fake HF repo id", () => {
    const d: Draft = { ...emptyDraft(), fineTune: { ...emptyDraft().fineTune, fineTuned: true, baseSource: "hf", baseHfRepo: "not a repo" } };
    expect(validateDraft(d, "create")["fineTune.baseHfRepo"]).toBeTruthy();
  });

  it.each(["a/b/c", "a", "-a/b", "a/b..c", `a/${"b".repeat(97)}`, "a b/c"])("rejects HF repo id %s", (repo) => {
    const d = base({ fineTune: { ...emptyDraft().fineTune, fineTuned: true, baseSource: "hf", baseHfRepo: repo } });
    expect(validateDraft(d, "create")["fineTune.baseHfRepo"]).toBeTruthy();
  });

  it("accepts a real-looking HF repo id", () => {
    const d = base({ fineTune: { ...emptyDraft().fineTune, fineTuned: true, baseSource: "hf", baseHfRepo: "meta-llama/Llama-3.1-8B" } });
    expect(validateDraft(d, "create")).toEqual({});
  });

  it("requires a valid weights repo id when weights are shared", () => {
    const ft = { ...emptyDraft().fineTune, fineTuned: true, weightsShared: true };
    expect(validateDraft(base({ fineTune: ft }), "create")["fineTune.weightsHfRepo"]).toBeTruthy();
    expect(validateDraft(base({ fineTune: { ...ft, weightsHfRepo: "x" } }), "create")["fineTune.weightsHfRepo"]).toBeTruthy();
    expect(validateDraft(base({ fineTune: { ...ft, weightsHfRepo: "kim/ft" } }), "create")).toEqual({});
  });

  it("ignores fine-tune fields when the answer is No", () => {
    const d = base({ fineTune: { ...emptyDraft().fineTune, fineTuned: false, baseSource: "hf", baseHfRepo: "not a repo", weightsShared: true } });
    expect(validateDraft(d, "create")).toEqual({});
  });

  it.each(["ab", "a--b", "a-", "-ab", "Ab-c", "a".repeat(61), "123e4567-e89b-12d3-a456-426614174000"])("rejects slug %s on create", (slug) => {
    expect(validateDraft({ ...emptyDraft(), title: "t", summary: "s", slug }, "create").slug).toBeTruthy();
  });

  it.each(["abc", "code-reviewer", "a".repeat(60), ""])("accepts slug %s on create", (slug) => {
    expect(validateDraft({ ...emptyDraft(), title: "t", summary: "s", slug }, "create").slug).toBeUndefined();
  });

  it("ignores the slug in edit mode", () => {
    expect(validateDraft({ ...emptyDraft(), title: "t", summary: "s", slug: "ab" }, "edit").slug).toBeUndefined();
  });
});

describe("slugify", () => {
  it("lowercases and joins words with single hyphens", () => expect(slugify("  Code Reviewer: v2!  ")).toBe("code-reviewer-v2"));

  it("treats non-ASCII as a separator, like the server", () => expect(slugify("Café Bot")).toBe("caf-bot"));

  it("truncates to 60 without a trailing hyphen", () => {
    expect(slugify("a".repeat(70))).toBe("a".repeat(60));
    expect(slugify(`${"a".repeat(59)} bcd`)).toBe("a".repeat(59));
  });

  it("falls back to 3 or more characters", () => {
    expect(slugify("!!")).toBe("system");
    expect(slugify("AI")).toBe("ai-system");
    expect(slugify("!!").length).toBeGreaterThanOrEqual(3);
  });
});

describe("listingToDraft", () => {
  it("round-trips a listing into an unchanged request", () => {
    const listing = listingDetail({
      categories: ["contracts"],
      version: listingVersion({
        sections: {
          configuration: { notes: "Notes." },
          knowledge: [{ title: "Docs", description: "About.", url: "https://example.com" }],
          fineTune: {
            fineTuned: true,
            baseModel: { source: "hf", hfRepo: "meta-llama/Llama-3.1-8B" },
            relation: "finetune",
            weights: { shared: true, hfRepo: "kim/ft", sha: "abc", license: "mit", gated: false },
          },
        },
      }),
    });
    const d = listingToDraft(listing);
    expect(d.slug).toBe("contract-reviewer");
    expect(d.changelog).toBe("");
    expect(d.hasManifest).toBe(true);
    expect(d.fineTune).toMatchObject({ weightsLicense: "mit", weightsGated: false });
    const r = draftToRequest(d, "edit");
    expect(r.manifest).toEqual(manifest());
    expect(r.sections).toEqual({
      configuration: { notes: "Notes." },
      knowledge: [{ title: "Docs", description: "About.", url: "https://example.com" }],
      fineTune: { fineTuned: true, baseModel: { source: "hf", hfRepo: "meta-llama/Llama-3.1-8B" }, relation: "finetune", weights: { shared: true, hfRepo: "kim/ft" } },
    });
    expect(r).not.toHaveProperty("slug");
    expect(r.body).toBe("Paste a contract and get the risky clauses back.");
  });

  it("leaves fine-tune unanswered and the node empty when the listing has neither", () => {
    const d = listingToDraft(listingDetail({ body: undefined, version: listingVersion({ manifest: undefined }) }));
    expect(d.fineTune.fineTuned).toBeNull();
    expect(d.hasManifest).toBe(false);
    expect(d.body).toBe("");
    expect(draftToRequest(d, "edit").manifest).toBeUndefined();
  });
});

describe("importToDraft", () => {
  it("fills the node and a blank name from the imported manifest", () => {
    const resp: ImportResponse = { manifest: manifest(), dropped: [{ path: "nodes[0].headers", reason: "NOT_ALLOWED" }], rejected: [] };
    const d = importToDraft(resp, emptyDraft());
    expect(d.title).toBe("Contract Reviewer");
    expect(d.node).toEqual({
      name: "Contract Reviewer",
      description: "Reads contracts and flags risky clauses.",
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      systemInstructions: "Review the contract and list risky clauses.",
      features: ["text"],
      categories: ["contracts"],
    });
  });

  it("keeps a name the publisher already wrote", () => {
    expect(importToDraft({ manifest: manifest(), dropped: [], rejected: [] }, base({ title: "Mine" })).title).toBe("Mine");
  });

  it("changes nothing without a manifest", () => {
    const prev = base();
    expect(importToDraft({ dropped: [], rejected: [{ path: "nodes[0].name", code: "REQUIRED", message: "name is required." }] }, prev)).toBe(prev);
  });
});
