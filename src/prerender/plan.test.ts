import { describe, expect, it } from "vitest";
import { planPages } from "./plan";

const L = (o: Record<string, unknown>) => ({ id: "ID", slug: "ok-slug", kind: "system", status: "public", title: "T", summary: "S",
  categories: ["finance"], publisher: { handle: "kim", displayName: "Kim" }, ...o });
const data = (o: Record<string, unknown>) => ({ generatedAt: "2026-12-26T00:00:00Z", truncated: false, listings: [], profiles: [], models: [], hfModels: [], ...o }) as never;
const files = (d: never) => planPages(d, "https://marketplace.butteryai.com").map((p) => p.file);

describe("planPages", () => {
  it("plans only public systems with safe slugs", () => {
    const d = data({ listings: [L({}), L({ slug: "a", status: "hidden" }), L({ slug: "b", status: "removed" }), L({ slug: "c", status: "inReview" }),
      L({ slug: "../x" }), L({ slug: "A_B" }), L({ slug: undefined }), L({ slug: "m", kind: "model" })] });
    expect(files(d)).toEqual(["systems/ok-slug.html"]);
  });
  it("skips unsafe model ids, ids with dot segments and non-public model listings", () => {
    const m = (provider: string, modelId: string, status = "public") => ({ provider, modelId, name: "n", listing: L({ kind: "model", status }) });
    const d = data({ models: [m("openai", "gpt-5.1"), m("deepinfra", "org/model.v2"), m("x", "a:b"), m("x", "a@b"), m("x", "../etc"), m("x", "a//b"), m("x", "ok", "hidden"), m("a/b", "c")] });
    expect(files(d)).toEqual(["models/openai/gpt-5.1.html", "models/deepinfra/org/model.v2.html"]);
  });
  it("plans HF models and profiles with safe names only", () => {
    const hf = (repoID: string) => ({ info: { repoID }, listing: L({ kind: "hfModel" }) });
    const pr = (handle: string, status?: string) => ({ profile: { handle, displayName: "D", status }, listingSlugs: [] });
    const d = data({ hfModels: [hf("meta-llama/Llama-3.1-8B"), hf("bad repo/x"), hf("a/b/c")], profiles: [pr("kim"), pr("Kim"), pr("x/y"), pr("bad_one", "suspended")] });
    expect(files(d)).toEqual(["models/hf/meta-llama/Llama-3.1-8B.html", "@kim.html"]);
  });
  it("uses the category share image, else default, and escapes nothing itself", () => {
    const [p] = planPages(data({ listings: [L({ categories: ["weird", "sales"] })] }), "https://marketplace.butteryai.com");
    expect(p.image).toBe("https://marketplace.butteryai.com/share/sales.png");
    const [q] = planPages(data({ listings: [L({ categories: ["weird"] })] }), "https://marketplace.butteryai.com");
    expect(q.image).toBe("https://marketplace.butteryai.com/share/default.png");
  });
  it("keeps the first of duplicate files", () => {
    expect(files(data({ listings: [L({}), L({ id: "ID2" })] }))).toEqual(["systems/ok-slug.html"]);
  });
});

describe("planPages: hostile names never leave the output directory", () => {
  it("skips HF repo ids with dot segments", () => {
    const hf = (repoID: string) => ({ info: { repoID }, listing: L({ kind: "hfModel" }) });
    expect(files(data({ hfModels: [hf("../x"), hf("a/.."), hf("./x"), hf("a/."), hf("ok/repo")] }))).toEqual(["models/hf/ok/repo.html"]);
  });
  it("skips non-public HF listings", () => {
    expect(files(data({ hfModels: [{ info: { repoID: "a/b" }, listing: L({ kind: "hfModel", status: "hidden" }) }] }))).toEqual([]);
  });
  it("never emits a file path containing a dot segment or a leading slash", () => {
    const d = data({
      listings: [L({ slug: "..", }), L({ slug: "/etc" })],
      models: [{ provider: "..", modelId: "x", name: "n", listing: L({ kind: "model" }) }],
      profiles: [{ profile: { handle: "../x", displayName: "D" }, listingSlugs: [] }],
    });
    expect(files(d)).toEqual([]);
  });
});

describe("planPages: page content", () => {
  const origin = "https://marketplace.butteryai.com";

  it("builds the system path, title, description and body", () => {
    const [p] = planPages(data({ listings: [L({ title: "Contract <Review>", summary: "Reads & flags", categories: ["contracts", "sales"] })] }), origin);
    expect(p.path).toBe("/systems/ok-slug");
    expect(p.title).toBe("Contract <Review> · ButteryAI Marketplace");
    expect(p.description).toBe("Reads & flags");
    expect(p.bodyHtml).toContain("<h1>Contract &lt;Review&gt;</h1>");
    expect(p.bodyHtml).toContain("<p>Reads &amp; flags</p>");
    expect(p.bodyHtml).toContain('<a href="/@kim">Kim</a>');
    expect(p.bodyHtml).toContain("<li>Contracts</li>");
    expect(p.bodyHtml).toContain("<li>Sales</li>");
  });
  it("escapes every dynamic value in the body", () => {
    const evil = `"><script>alert(1)</script>`;
    const [p] = planPages(data({ listings: [L({ title: evil, summary: evil, categories: [evil], publisher: { handle: "kim", displayName: evil } })] }), origin);
    expect(p.bodyHtml).not.toContain("<script>");
    expect(p.bodyHtml).not.toContain(`"><`);
  });
  it("omits the publisher link when the handle is unsafe or missing", () => {
    const [a] = planPages(data({ listings: [L({ publisher: { handle: "../x", displayName: "X" } })] }), origin);
    const [b] = planPages(data({ listings: [L({ publisher: undefined })] }), origin);
    expect(a.bodyHtml).not.toContain("<a ");
    expect(b.bodyHtml).not.toContain("<a ");
  });
  it("tolerates a trailing slash on the site origin", () => {
    const [p] = planPages(data({ listings: [L({ categories: ["finance"] })] }), `${origin}/`);
    expect(p.image).toBe(`${origin}/share/finance.png`);
  });
  it("falls back to the site description when the summary is blank", () => {
    const [p] = planPages(data({ listings: [L({ summary: "  " })] }), origin);
    expect(p.description).toBe("Publish your AI. Use everyone else's.");
  });
  it("plans model, HF and profile pages with their own titles and paths", () => {
    const d = data({
      models: [{ provider: "openai", modelId: "gpt-5.1", name: "GPT-5.1", listing: L({ kind: "model", summary: "Fast" }) }],
      hfModels: [{ info: { repoID: "meta-llama/Llama-3.1-8B" }, listing: L({ kind: "hfModel", summary: "Open weights" }) }],
      profiles: [{ profile: { handle: "kim", displayName: "Kim Lee", bio: "Builds agents" }, listingSlugs: [] }],
    });
    const [m, h, pr] = planPages(d, origin);
    expect([m.path, m.title, m.description]).toEqual(["/models/openai/gpt-5.1", "GPT-5.1 · ButteryAI Marketplace", "Fast"]);
    expect([h.path, h.title, h.description]).toEqual(["/models/hf/meta-llama/Llama-3.1-8B", "meta-llama/Llama-3.1-8B · ButteryAI Marketplace", "Open weights"]);
    expect([pr.path, pr.title, pr.description]).toEqual(["/@kim", "Kim Lee · ButteryAI Marketplace", "Builds agents"]);
    expect(pr.image).toBe(`${origin}/share/default.png`);
  });
  it("orders pages systems, models, HF models, then profiles", () => {
    const d = data({
      listings: [L({})],
      models: [{ provider: "openai", modelId: "m", name: "n", listing: L({ kind: "model" }) }],
      hfModels: [{ info: { repoID: "a/b" }, listing: L({ kind: "hfModel" }) }],
      profiles: [{ profile: { handle: "kim", displayName: "D" }, listingSlugs: [] }],
    });
    expect(files(d)).toEqual(["systems/ok-slug.html", "models/openai/m.html", "models/hf/a/b.html", "@kim.html"]);
  });
  it("copes with an export that omits the optional arrays", () => {
    expect(planPages({ listings: [L({})] } as never, origin).map((p) => p.file)).toEqual(["systems/ok-slug.html"]);
  });
});
