import type {
  BaseModel,
  DisplaySections,
  FineTuneRelation,
  ImportResponse,
  ListingDetail,
  ManifestNode,
  ManifestProvider,
  Price,
  PublishRequest,
} from "@/api/types";

export type PublishMode = "create" | "edit";

export const PROVIDERS: readonly { value: ManifestProvider; label: string }[] = [
  { value: "anthropic", label: "Anthropic" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Google Gemini" },
  { value: "xai", label: "xAI" },
  { value: "mistral", label: "Mistral" },
  { value: "deepseek", label: "DeepSeek" },
  { value: "verda", label: "Verda" },
  { value: "deepinfra", label: "DeepInfra" },
  { value: "local", label: "Local" },
];

export const RELATIONS: readonly { value: FineTuneRelation; label: string }[] = [
  { value: "finetune", label: "Fine-tune" },
  { value: "adapter", label: "Adapter" },
  { value: "merge", label: "Merge" },
  { value: "quantized", label: "Quantized" },
];

export const LIMITS = {
  title: 80,
  summary: 200,
  body: 20000,
  categories: 5,
  category: 30,
  changelog: 500,
  notes: 4000,
  entries: 20,
  entryName: 80,
  entryDescription: 500,
  result: 200,
  license: 80,
  url: 300,
  nodeName: 80,
  nodeDescription: 500,
  instructionsBytes: 16384,
  slugMin: 3,
  slugMax: 60,
} as const;

export type DraftNode = {
  name: string;
  description: string;
  provider: ManifestProvider | "";
  model: string;
  systemInstructions: string;
  features?: string[];
  categories?: string[];
};

export type DraftKnowledge = { title: string; description: string; url: string };
export type DraftAction = { name: string; description: string };
export type DraftEval = { name: string; description: string; result: string };
export type DraftSource = { name: string; license: string; url: string };

export type DraftFineTune = {
  fineTuned: boolean | null;
  baseSource: "catalog" | "hf";
  baseProvider: string;
  baseModelId: string;
  baseHfRepo: string;
  relation: FineTuneRelation | "";
  weightsShared: boolean;
  weightsHfRepo: string;
  weightsLicense: string;
  weightsGated: boolean | null;
};

export type Draft = {
  title: string;
  slug: string;
  summary: string;
  body: string;
  categories: string[];
  changelog: string;
  node: DraftNode;
  hasManifest?: boolean;
  configurationNotes: string;
  knowledge: DraftKnowledge[];
  actions: DraftAction[];
  evals: DraftEval[];
  trainingData: { description: string; sources: DraftSource[] };
  fineTune: DraftFineTune;
};

export const FREE: Price = { model: "free", amount: 0, currency: "USD" };

export function emptyDraft(): Draft {
  return {
    title: "",
    slug: "",
    summary: "",
    body: "",
    categories: [],
    changelog: "",
    node: { name: "", description: "", provider: "", model: "", systemInstructions: "" },
    configurationNotes: "",
    knowledge: [],
    actions: [],
    evals: [],
    trainingData: { description: "", sources: [] },
    fineTune: {
      fineTuned: null,
      baseSource: "catalog",
      baseProvider: "",
      baseModelId: "",
      baseHfRepo: "",
      relation: "",
      weightsShared: false,
      weightsHfRepo: "",
      weightsLicense: "",
      weightsGated: null,
    },
  };
}

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,119}$/;
const HF_PART = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
const encoder = new TextEncoder();

const chars = (s: string) => [...s.trim()].length;
const blank = (s: string) => s.trim() === "";
const allBlank = (o: Record<string, string>) => Object.values(o).every(blank);

const isHFRepo = (s: string): boolean => {
  const parts = s.trim().split("/");
  return parts.length === 2 && parts.every((p) => HF_PART.test(p) && !p.includes(".."));
};

const isSafeURL = (raw: string): boolean => {
  const url = raw.trim();
  if (chars(url) > LIMITS.url || url.slice(0, 8).toLowerCase() !== "https://") return false;
  if (/[\s\\\p{Cc}]/u.test(url)) return false;
  const authority = url.slice(8).split(/[/?#]/)[0];
  return !authority.includes("@") && /^[\p{L}\p{N}]/u.test(authority);
};

export function slugify(title: string): string {
  let out = "";
  let pending = false;
  for (const ch of title) {
    const c = ch >= "A" && ch <= "Z" ? ch.toLowerCase() : ch;
    if ((c >= "a" && c <= "z") || (c >= "0" && c <= "9")) {
      if (pending && out) out += "-";
      pending = false;
      out += c;
    } else {
      pending = true;
    }
  }
  if (out.length > LIMITS.slugMax) out = out.slice(0, LIMITS.slugMax).replace(/-+$/, "");
  if (!out) return "system";
  if (out.length < LIMITS.slugMin || UUID_SHAPE.test(out)) return `${out}-system`;
  return out;
}

export const kebab = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LIMITS.category)
    .replace(/-+$/, "");

const nodeActive = (d: Draft): boolean => {
  const n = d.node;
  return Boolean(d.hasManifest || n.provider || !blank(n.model) || !blank(n.systemInstructions) || !blank(n.description) || !blank(n.name));
};

export function validateDraft(d: Draft, mode: PublishMode): Record<string, string> {
  const e: Record<string, string> = {};
  const max = (key: string, value: string, limit: number, what: string) => {
    if (chars(value) > limit) e[key] = `Keep ${what} to ${limit.toLocaleString("en-US")} characters.`;
  };

  if (blank(d.title)) e.title = "Add a name.";
  else max("title", d.title, LIMITS.title, "the name");

  if (mode === "create" && !blank(d.slug)) {
    const slug = d.slug.trim();
    if (!KEBAB.test(slug) || slug.length < LIMITS.slugMin || slug.length > LIMITS.slugMax)
      e.slug = "Use 3 to 60 lowercase letters and digits, with single hyphens between words.";
    else if (UUID_SHAPE.test(slug)) e.slug = "The address can't look like an ID.";
  }

  if (blank(d.summary)) e.summary = "Add a summary.";
  else max("summary", d.summary, LIMITS.summary, "the summary");

  max("body", d.body, LIMITS.body, "the description");

  if (d.categories.length > LIMITS.categories) e.categories = `Pick up to ${LIMITS.categories} categories.`;
  else if (d.categories.some((c) => !KEBAB.test(c) || c.length > LIMITS.category))
    e.categories = "Categories use lowercase letters and digits with single hyphens, up to 30 characters.";

  max("changelog", d.changelog, LIMITS.changelog, "what changed");

  if (nodeActive(d)) {
    const n = d.node;
    max("node.name", n.name, LIMITS.nodeName, "the node name");
    max("node.description", n.description, LIMITS.nodeDescription, "the node description");
    if (!n.provider) e["node.provider"] = "Pick a provider.";
    if (blank(n.model)) e["node.model"] = "Add a model id.";
    else if (!MODEL_ID.test(n.model.trim()))
      e["node.model"] = "Model ids use letters, digits and . _ : / @ + -, start with a letter or digit, and are up to 120 characters.";
    if (encoder.encode(n.systemInstructions.trim()).length > LIMITS.instructionsBytes)
      e["node.systemInstructions"] = "System instructions must be 16,384 bytes or fewer.";
  }

  max("configurationNotes", d.configurationNotes, LIMITS.notes, "the notes");

  const list = <T extends Record<string, string>>(
    key: string,
    items: T[],
    check: (item: T, at: string) => void,
  ) => {
    const used = items.filter((i) => !allBlank(i));
    if (used.length > LIMITS.entries) e[key] = `Add up to ${LIMITS.entries} entries.`;
    items.forEach((item, i) => {
      if (!allBlank(item)) check(item, `${key}.${i}`);
    });
  };
  const named = (at: string, field: string, value: string, what: string) => {
    if (blank(value)) e[`${at}.${field}`] = `Add ${what}.`;
    else max(`${at}.${field}`, value, LIMITS.entryName, what.replace(/^an? /, "the "));
  };
  const url = (at: string, value: string) => {
    if (!blank(value) && !isSafeURL(value)) e[`${at}.url`] = "Use an https:// link of up to 300 characters.";
  };

  list("knowledge", d.knowledge, (k, at) => {
    named(at, "title", k.title, "a title");
    max(`${at}.description`, k.description, LIMITS.entryDescription, "the description");
    url(at, k.url);
  });
  list("actions", d.actions, (a, at) => {
    named(at, "name", a.name, "a name");
    max(`${at}.description`, a.description, LIMITS.entryDescription, "the description");
  });
  list("evals", d.evals, (v, at) => {
    named(at, "name", v.name, "a name");
    max(`${at}.description`, v.description, LIMITS.entryDescription, "the description");
    max(`${at}.result`, v.result, LIMITS.result, "the result");
  });
  max("trainingData.description", d.trainingData.description, LIMITS.entryDescription, "the description");
  list("trainingData.sources", d.trainingData.sources, (s, at) => {
    named(at, "name", s.name, "a name");
    max(`${at}.license`, s.license, LIMITS.license, "the license");
    url(at, s.url);
  });

  const ft = d.fineTune;
  if (ft.fineTuned) {
    if (ft.baseSource === "hf" && !blank(ft.baseHfRepo) && !isHFRepo(ft.baseHfRepo))
      e["fineTune.baseHfRepo"] = "Use a Hugging Face repo id like owner/model.";
    if (ft.baseSource === "catalog" && !blank(ft.baseModelId) && (blank(ft.baseProvider) || !MODEL_ID.test(ft.baseModelId.trim())))
      e["fineTune.baseModelId"] = "Pick a base model from the catalog.";
    if (ft.weightsShared) {
      if (blank(ft.weightsHfRepo)) e["fineTune.weightsHfRepo"] = "Add the Hugging Face repo that holds the weights.";
      else if (!isHFRepo(ft.weightsHfRepo)) e["fineTune.weightsHfRepo"] = "Use a Hugging Face repo id like owner/model.";
    }
  }

  return e;
}

const trimmed = <K extends string>(o: Record<K, string>, required: K[], optional: K[]) => {
  const out: Partial<Record<K, string>> = {};
  for (const k of required) out[k] = o[k].trim();
  for (const k of optional) if (!blank(o[k])) out[k] = o[k].trim();
  return out;
};

function buildNode(d: Draft): ManifestNode | undefined {
  const n = d.node;
  if (!nodeActive(d) || !n.provider) return undefined;
  const node: ManifestNode = { name: n.name.trim() || d.title.trim(), provider: n.provider, model: n.model.trim() };
  if (!blank(n.description)) node.description = n.description.trim();
  if (!blank(n.systemInstructions)) node.systemInstructions = n.systemInstructions.trim();
  if (n.features?.length) node.features = n.features;
  if (n.categories?.length) node.categories = n.categories;
  return node;
}

function buildFineTune(ft: DraftFineTune): DisplaySections["fineTune"] {
  if (ft.fineTuned === null) return undefined;
  if (!ft.fineTuned) return { fineTuned: false };
  const out: NonNullable<DisplaySections["fineTune"]> = { fineTuned: true };
  let baseModel: BaseModel | undefined;
  if (ft.baseSource === "hf" && !blank(ft.baseHfRepo)) baseModel = { source: "hf", hfRepo: ft.baseHfRepo.trim() };
  if (ft.baseSource === "catalog" && !blank(ft.baseModelId) && !blank(ft.baseProvider))
    baseModel = { source: "catalog", provider: ft.baseProvider.trim(), modelId: ft.baseModelId.trim() };
  if (baseModel) out.baseModel = baseModel;
  if (ft.relation) out.relation = ft.relation;
  if (ft.weightsShared) out.weights = { shared: true, hfRepo: ft.weightsHfRepo.trim() };
  return out;
}

function buildSections(d: Draft): DisplaySections {
  const s: DisplaySections = {};
  if (!blank(d.configurationNotes)) s.configuration = { notes: d.configurationNotes.trim() };
  const knowledge = d.knowledge.filter((k) => !allBlank(k)).map((k) => trimmed(k, ["title", "description"], ["url"]));
  if (knowledge.length) s.knowledge = knowledge as NonNullable<DisplaySections["knowledge"]>;
  const actions = d.actions.filter((a) => !allBlank(a)).map((a) => trimmed(a, ["name", "description"], []));
  if (actions.length) s.actions = actions as NonNullable<DisplaySections["actions"]>;
  const evals = d.evals.filter((v) => !allBlank(v)).map((v) => trimmed(v, ["name", "description"], ["result"]));
  if (evals.length) s.evals = evals as NonNullable<DisplaySections["evals"]>;
  const sources = d.trainingData.sources.filter((t) => !allBlank(t)).map((t) => trimmed(t, ["name"], ["license", "url"]));
  if (!blank(d.trainingData.description) || sources.length)
    s.trainingData = {
      description: d.trainingData.description.trim(),
      sources: sources as NonNullable<DisplaySections["trainingData"]>["sources"],
    };
  const fineTune = buildFineTune(d.fineTune);
  if (fineTune) s.fineTune = fineTune;
  return s;
}

export function draftToRequest(d: Draft, mode: PublishMode): PublishRequest {
  const req: PublishRequest = {
    title: d.title.trim(),
    summary: d.summary.trim(),
    body: d.body.trim(),
    categories: [...new Set(d.categories)],
    price: FREE,
  };
  if (mode === "create" && !blank(d.slug)) req.slug = d.slug.trim();
  const node = buildNode(d);
  if (node) req.manifest = { manifestVersion: 1, nodes: [node] };
  const sections = buildSections(d);
  if (mode === "edit" || Object.keys(sections).length) req.sections = sections;
  if (!blank(d.changelog)) req.changelog = d.changelog.trim();
  return req;
}

export function listingToDraft(l: ListingDetail): Draft {
  const empty = emptyDraft();
  const s = l.version.sections;
  const n = l.version.manifest?.nodes[0];
  const ft = s.fineTune;
  const base = ft?.baseModel;
  return {
    ...empty,
    title: l.title,
    slug: l.slug ?? "",
    summary: l.summary,
    body: l.body ?? "",
    categories: [...l.categories],
    node: n
      ? {
          name: n.name,
          description: n.description ?? "",
          provider: n.provider,
          model: n.model,
          systemInstructions: n.systemInstructions ?? "",
          ...(n.features?.length ? { features: [...n.features] } : {}),
          ...(n.categories?.length ? { categories: [...n.categories] } : {}),
        }
      : empty.node,
    hasManifest: Boolean(n),
    configurationNotes: s.configuration?.notes ?? "",
    knowledge: (s.knowledge ?? []).map((k) => ({ title: k.title, description: k.description ?? "", url: k.url ?? "" })),
    actions: (s.actions ?? []).map((a) => ({ name: a.name, description: a.description ?? "" })),
    evals: (s.evals ?? []).map((v) => ({ name: v.name, description: v.description ?? "", result: v.result ?? "" })),
    trainingData: {
      description: s.trainingData?.description ?? "",
      sources: (s.trainingData?.sources ?? []).map((t) => ({ name: t.name, license: t.license ?? "", url: t.url ?? "" })),
    },
    fineTune: ft
      ? {
          fineTuned: ft.fineTuned,
          baseSource: base?.source ?? "catalog",
          baseProvider: base?.source === "catalog" ? base.provider : "",
          baseModelId: base?.source === "catalog" ? base.modelId : "",
          baseHfRepo: base?.source === "hf" ? base.hfRepo : "",
          relation: ft.relation ?? "",
          weightsShared: ft.weights?.shared ?? false,
          weightsHfRepo: ft.weights?.hfRepo ?? "",
          weightsLicense: ft.weights?.license ?? "",
          weightsGated: ft.weights?.gated ?? null,
        }
      : empty.fineTune,
  };
}

export function importToDraft(resp: ImportResponse, prev: Draft): Draft {
  const n = resp.manifest?.nodes[0];
  if (!n) return prev;
  return {
    ...prev,
    title: blank(prev.title) ? n.name : prev.title,
    node: {
      name: n.name,
      description: n.description ?? "",
      provider: n.provider,
      model: n.model,
      systemInstructions: n.systemInstructions ?? "",
      ...(n.features?.length ? { features: [...n.features] } : {}),
      ...(n.categories?.length ? { categories: [...n.categories] } : {}),
    },
  };
}
