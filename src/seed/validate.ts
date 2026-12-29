import type { ManifestProvider, PublishRequest } from "@/api/types";
import { CATEGORIES } from "@/lib/categories";

export type SeedFile = { file: string; listing: PublishRequest };

const PROVIDERS: readonly ManifestProvider[] = [
  "anthropic",
  "openai",
  "gemini",
  "xai",
  "mistral",
  "deepseek",
  "verda",
  "deepinfra",
  "local",
];

const FORBIDDEN_KEYS = new Set(
  [
    "endpoint",
    "baseEndpoint",
    "url",
    "urls",
    "uri",
    "headers",
    "remoteMetadata",
    "capabilities",
    "tools",
    "availableTools",
    "environments",
    "fallbackModels",
    "collaboration",
    "pinnedKnowledgeIds",
    "apiKey",
    "token",
    "secret",
    "password",
    "credentials",
    "authorization",
  ].map((k) => k.toLowerCase()),
);

const MIN_LISTINGS = 5;
const MAX_LISTINGS = 10;
const MAX_CATEGORIES = 2;
const MAX_INSTRUCTION_BYTES = 16384;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,119}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID_SHAPED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;
const BAD_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/u;
const LINE_BREAKS = /[\n\u2028\u2029]/;
const BRAND_WORDS =
  /\b(seamless|cutting-edge|revolutionary|empower(?:s|ed|ing|ment)?|unlock(?:s|ed|ing)?|black box|next-gen|game-changing|first-class|trustworthy AI|verified|accuracy)\b/gi;

const length = (s: string): number => [...s].length;
const bytes = (s: string): number => new TextEncoder().encode(s).length;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const strings = (value: unknown, path: string, out: [string, string][] = []): [string, string][] => {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (isRecord(value)) for (const [k, v] of Object.entries(value)) strings(v, path ? `${path}.${k}` : k, out);
  return out;
};

const keyPaths = (value: unknown, path: string, out: [string, string][] = []): [string, string][] => {
  if (Array.isArray(value)) value.forEach((v, i) => keyPaths(v, `${path}[${i}]`, out));
  else if (isRecord(value)) {
    for (const [k, v] of Object.entries(value)) {
      out.push([k, `${path}.${k}`]);
      keyPaths(v, `${path}.${k}`, out);
    }
  }
  return out;
};

const checkListing = (listing: PublishRequest, add: (rule: string, detail: string) => void): void => {
  const l = listing as unknown as Record<string, unknown>;

  const slug = l.slug;
  if (typeof slug !== "string" || slug.length < 3 || slug.length > 60 || !SLUG.test(slug) || UUID_SHAPED.test(slug)) {
    add("slug", "slug must be 3 to 60 kebab-case characters and not shaped like a UUID");
  }

  const title = l.title;
  if (typeof title !== "string" || length(title) < 1 || length(title) > 80) add("title-length", "title must be 1 to 80 characters");
  const summary = l.summary;
  if (typeof summary !== "string" || length(summary) < 1 || length(summary) > 200) {
    add("summary-length", "summary must be 1 to 200 characters");
  }
  for (const field of ["title", "summary"] as const) {
    const v = l[field];
    if (typeof v === "string" && LINE_BREAKS.test(v)) add("single-line", `${field} must be on one line`);
  }

  for (const [field, max] of [
    ["body", 20000],
    ["changelog", 500],
  ] as const) {
    const v = l[field];
    if (typeof v === "string" && length(v) > max) add("field-length", `${field} is over ${max} characters`);
  }
  if (typeof l.body !== "string") add("field-length", "body is required");

  const categories = l.categories;
  if (!Array.isArray(categories) || categories.length < 1 || categories.length > MAX_CATEGORIES) {
    add("category", `categories must hold 1 to ${MAX_CATEGORIES} entries`);
  } else {
    for (const c of categories) if (typeof c !== "string" || !CATEGORIES.includes(c)) add("category", `"${String(c)}" is not a site category`);
  }

  const price = l.price;
  if (!isRecord(price) || price.model !== "free" || price.amount !== 0 || price.currency !== "USD") {
    add("price", "price must be Free");
  }

  const manifest = l.manifest;
  const nodes = isRecord(manifest) ? manifest.nodes : undefined;
  if (!isRecord(manifest) || manifest.manifestVersion !== 1 || !Array.isArray(nodes) || nodes.length !== 1) {
    add("node-count", "manifest must have manifestVersion 1 and exactly one node");
  } else {
    const node = nodes[0] as unknown;
    if (!isRecord(node)) {
      add("node-count", "node must be an object");
    } else {
      if (typeof node.provider !== "string" || !PROVIDERS.includes(node.provider as ManifestProvider)) {
        add("provider", `"${String(node.provider)}" is not one of the nine providers`);
      }
      if (typeof node.model !== "string" || !MODEL_ID.test(node.model)) add("model", `"${String(node.model)}" is not a valid model id`);
      if (typeof node.name !== "string" || length(node.name) < 1 || length(node.name) > 80) add("node-text", "node name must be 1 to 80 characters");
      if (node.description !== undefined && (typeof node.description !== "string" || length(node.description) > 500)) {
        add("node-text", "node description must be at most 500 characters");
      }
      const instructions = node.systemInstructions;
      if (typeof instructions !== "string" || instructions.trim() === "") add("instructions-missing", "node needs systemInstructions");
      else if (bytes(instructions) > MAX_INSTRUCTION_BYTES) {
        add("instructions-size", `systemInstructions is ${bytes(instructions)} bytes, over ${MAX_INSTRUCTION_BYTES}`);
      }
    }
    for (const [key, path] of keyPaths(manifest, "manifest")) {
      if (FORBIDDEN_KEYS.has(key.toLowerCase())) add("forbidden-key", path);
    }
  }

  for (const [path, text] of strings(l, "")) {
    if (text.includes("${")) add("placeholder", `${path} contains a placeholder`);
    if (text.includes("@") && EMAIL.test(text)) add("email", `${path} contains an email address`);
    if (BAD_CHARS.test(text)) add("text-chars", `${path} contains a control or invisible character`);
    const words = [...new Set([...text.matchAll(BRAND_WORDS)].map((m) => m[0].toLowerCase()))];
    if (words.length > 0) add("brand-word", `${path} uses ${words.map((w) => `"${w}"`).join(", ")}`);
  }
};

export function validateSeed(files: SeedFile[]): string[] {
  const problems: string[] = [];

  if (files.length < MIN_LISTINGS || files.length > MAX_LISTINGS) {
    problems.push(`set: set-size: expected ${MIN_LISTINGS} to ${MAX_LISTINGS} listings, got ${files.length}`);
  }

  const firstFileForSlug = new Map<string, string>();
  for (const { file, listing } of files) {
    checkListing(listing, (rule, detail) => problems.push(`${file}: ${rule}: ${detail}`));
    const slug = listing.slug;
    if (typeof slug !== "string") continue;
    const first = firstFileForSlug.get(slug);
    if (first !== undefined) problems.push(`${file}: duplicate-slug: "${slug}" is also used by ${first}`);
    else firstFileForSlug.set(slug, file);
  }

  return problems;
}
