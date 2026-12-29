import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Manifest, ManifestNode, PublishRequest } from "@/api/types";
import { SEED_ORDER } from "./plan";
import { validateSeed, type SeedFile } from "./validate";

const node = (over: Record<string, unknown> = {}): ManifestNode =>
  ({
    name: "Reviewer",
    description: "Reviews things.",
    provider: "anthropic",
    model: "claude-sonnet-5-5",
    systemInstructions: "You review documents.\nBe brief.",
    features: ["review"],
    categories: ["research"],
    ...over,
  }) as ManifestNode;

const listing = (slug: string, over: Record<string, unknown> = {}): PublishRequest =>
  ({
    slug,
    title: `Title ${slug}`,
    summary: "Does one clear thing.",
    categories: ["research"],
    price: { model: "free", amount: 0, currency: "USD" },
    body: "## What it does\n\nIt helps.",
    manifest: { manifestVersion: 1, nodes: [node()] } as Manifest,
    sections: { configuration: { notes: "Adjust the instructions." } },
    changelog: "First release.",
    ...over,
  }) as PublishRequest;

const file = (slug: string, over: Record<string, unknown> = {}): SeedFile => ({
  file: `${slug}.json`,
  listing: listing(slug, over),
});

const validSet = (count = 5): SeedFile[] => Array.from({ length: count }, (_, i) => file(`seed-listing-${i + 1}`));

const withFirst = (over: Record<string, unknown>): SeedFile[] => {
  const set = validSet();
  set[0] = file("seed-listing-1", over);
  return set;
};

const withNode = (nodeOver: Record<string, unknown>): SeedFile[] =>
  withFirst({ manifest: { manifestVersion: 1, nodes: [node(nodeOver)] } });

const expectOne = (problems: string[], rule: string) => {
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain(`: ${rule}: `);
};

describe("validateSeed", () => {
  it("accepts a valid set", () => {
    expect(validateSeed(validSet())).toEqual([]);
  });

  it.each(["headers", "endpoint", "apiKey", "Authorization", "remoteMetadata", "tools"])(
    "forbidden key %s",
    (key) => {
      expectOne(validateSeed(withNode({ [key]: { x: "y" } })), "forbidden-key");
    },
  );

  it("forbidden key nested deeper in the manifest", () => {
    expectOne(validateSeed(withNode({ extra: [{ inner: { Secret: "x" } }] })), "forbidden-key");
  });

  it("placeholder in instructions", () => {
    expectOne(validateSeed(withNode({ systemInstructions: "Use ${NAME} here." })), "placeholder");
  });

  it("provider outside the nine", () => {
    expectOne(validateSeed(withNode({ provider: "acme" })), "provider");
  });

  it("model with a space", () => {
    expectOne(validateSeed(withNode({ model: "claude sonnet" })), "model");
  });

  it("category outside the list", () => {
    expectOne(validateSeed(withFirst({ categories: ["pets"] })), "category");
  });

  it("no categories", () => {
    expectOne(validateSeed(withFirst({ categories: [] })), "category");
  });

  it("more than two categories", () => {
    expectOne(validateSeed(withFirst({ categories: ["research", "writing", "data"] })), "category");
  });

  it("price not free", () => {
    expectOne(validateSeed(withFirst({ price: { model: "paid", amount: 5, currency: "USD" } })), "price");
  });

  it("missing price", () => {
    expectOne(validateSeed(withFirst({ price: undefined })), "price");
  });

  it("duplicate slug", () => {
    const set = validSet();
    set[1] = { file: "other.json", listing: listing("seed-listing-1") };
    expectOne(validateSeed(set), "duplicate-slug");
  });

  it("slug not kebab", () => {
    expectOne(validateSeed(withFirst({ slug: "Bad Slug" })), "slug");
  });

  it("missing slug", () => {
    expectOne(validateSeed(withFirst({ slug: undefined })), "slug");
  });

  it("slug shaped like a uuid", () => {
    expectOne(validateSeed(withFirst({ slug: "6f9619ff-8b86-d011-b42d-00c04fc964ff" })), "slug");
  });

  it("email-like string", () => {
    expectOne(validateSeed(withFirst({ body: "Write to jo@example.com for help." })), "email");
  });

  it("instructions over 16384 bytes", () => {
    expectOne(validateSeed(withNode({ systemInstructions: "a".repeat(16385) })), "instructions-size");
  });

  it("counts instruction bytes, not characters", () => {
    expectOne(validateSeed(withNode({ systemInstructions: "é".repeat(8193) })), "instructions-size");
  });

  it("instructions at exactly 16384 bytes pass", () => {
    expect(validateSeed(withNode({ systemInstructions: "a".repeat(16384) }))).toEqual([]);
  });

  it("missing instructions", () => {
    expectOne(validateSeed(withNode({ systemInstructions: undefined })), "instructions-missing");
  });

  it("node name over 80 characters", () => {
    expectOne(validateSeed(withNode({ name: "n".repeat(81) })), "node-text");
  });

  it("body over 20000 characters", () => {
    expectOne(validateSeed(withFirst({ body: "b".repeat(20001) })), "field-length");
  });

  it("title over 80 characters", () => {
    expectOne(validateSeed(withFirst({ title: "t".repeat(81) })), "title-length");
  });

  it("summary over 200 characters", () => {
    expectOne(validateSeed(withFirst({ summary: "s".repeat(201) })), "summary-length");
  });

  it("empty title", () => {
    expectOne(validateSeed(withFirst({ title: "" })), "title-length");
  });

  it("title on two lines", () => {
    expectOne(validateSeed(withFirst({ title: "One\nTwo" })), "single-line");
  });

  it("invisible character in text", () => {
    expectOne(validateSeed(withNode({ systemInstructions: "Be brief.\u200b" })), "text-chars");
  });

  it("control character in text", () => {
    expectOne(validateSeed(withFirst({ body: "Bell\u0007here" })), "text-chars");
  });

  it.each(["seamless", "Cutting-edge", "game-changing", "black box", "first-class", "trustworthy AI"])(
    "brand word %s",
    (word) => {
      expectOne(validateSeed(withFirst({ body: `A ${word} result.` })), "brand-word");
    },
  );

  it.each(["verified", "accuracy"])("claim word %s", (word) => {
    expectOne(validateSeed(withFirst({ body: `Checked for ${word}.` })), "brand-word");
  });

  it("allows unverified as a plain word", () => {
    expect(validateSeed(withFirst({ body: "Mark anything unverified." }))).toEqual([]);
  });

  it("not exactly one node", () => {
    const two = { manifestVersion: 1, nodes: [node(), node({ name: "Other" })] };
    expectOne(validateSeed(withFirst({ manifest: two })), "node-count");
  });

  it("set smaller than 5", () => {
    expectOne(validateSeed(validSet(4)), "set-size");
  });

  it("set larger than 10", () => {
    expectOne(validateSeed(validSet(11)), "set-size");
  });

  it("names the file in each problem", () => {
    const problems = validateSeed(withFirst({ categories: ["pets"] }));
    expect(problems[0].startsWith("seed-listing-1.json: ")).toBe(true);
  });
});

describe("the real seed files", () => {
  const dir = "scripts/seed";
  const read = (name: string): unknown => JSON.parse(readFileSync(`${dir}/${name}`, "utf8"));
  const files = (): SeedFile[] =>
    SEED_ORDER.map((slug) => ({
      file: `${slug}.json`,
      listing: (read(`${slug}.json`) as { listing: PublishRequest }).listing,
    }));

  it("are exactly the files in SEED_ORDER plus the profile", () => {
    expect(readdirSync(dir).sort()).toEqual([...SEED_ORDER.map((s) => `${s}.json`), "profile.json"].sort());
  });

  it("keeps the order from the brief", () => {
    expect(SEED_ORDER).toEqual([
      "contracts-reviewer",
      "support-triage",
      "research-brief",
      "finance-variance-notes",
      "sales-call-prep",
      "code-reviewer",
      "meeting-notes",
      "document-qa",
    ]);
  });

  it("use the file name as the slug", () => {
    for (const f of files()) expect(f.listing.slug).toBe(f.file.replace(/\.json$/, ""));
  });

  it("pass validation with no problems", () => {
    expect(validateSeed(files())).toEqual([]);
  });

  it("carry one node and a first-release changelog", () => {
    for (const { listing: l } of files()) {
      expect(l.manifest?.nodes).toHaveLength(1);
      expect(l.changelog).toBe("First release.");
      expect(l.sections?.configuration?.notes.length).toBeGreaterThan(0);
    }
  });

  it("hold a profile for buttery_team that accepts the content policy", () => {
    const p = read("profile.json") as Record<string, unknown>;
    expect(p.handle).toBe("buttery_team");
    expect(p.displayName).toBe("Buttery Team");
    expect(p.acceptContentPolicy).toBe(true);
    expect(String(p.bio ?? "").length).toBeLessThanOrEqual(500);
    if (p.avatarURL !== undefined) expect(String(p.avatarURL).startsWith("https://")).toBe(true);
  });
});
