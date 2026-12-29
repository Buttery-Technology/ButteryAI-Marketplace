import type {
  ActionItem,
  DisplaySections,
  EvalItem,
  FineTuneRelation,
  KnowledgeItem,
  ListingDetail,
  ManifestNode,
  TrainingSource,
  VersionRef,
} from "@/api/types";

export type SectionId =
  | "what"
  | "model"
  | "configuration"
  | "knowledge"
  | "actions"
  | "evals"
  | "trainingData"
  | "fineTune"
  | "scores"
  | "reviews"
  | "discussion"
  | "versions";

export type FineTune = NonNullable<DisplaySections["fineTune"]>;

type Section<I extends SectionId, D = Record<never, never>> = { id: I; title: string; visible: boolean } & D;

export type SectionModel =
  | Section<"what", { body: string; summary: string }>
  | Section<"model", { node?: Pick<ManifestNode, "provider" | "model"> }>
  | Section<"configuration", { instructions: string; notes: string }>
  | Section<"knowledge", { items: KnowledgeItem[] }>
  | Section<"actions", { items: ActionItem[] }>
  | Section<"evals", { items: EvalItem[] }>
  | Section<"trainingData", { description: string; sources: TrainingSource[] }>
  | Section<"fineTune", { fineTune?: FineTune }>
  | Section<"scores">
  | Section<"reviews">
  | Section<"discussion">
  | Section<"versions", { versions: VersionRef[] }>;

const filled = (s: string | undefined) => (s ?? "").trim() !== "";

const fineTuneVisible = (ft: FineTune | undefined) =>
  !!ft && (ft.fineTuned || ft.baseModel !== undefined || ft.relation !== undefined || ft.weights?.shared === true);

export function buildSections(d: ListingDetail): SectionModel[] {
  const sections = d.version.sections ?? {};
  const first = d.version.manifest?.nodes?.[0];
  const node = first ? { provider: first.provider, model: first.model } : undefined;
  const instructions = first?.systemInstructions ?? "";
  const notes = sections.configuration?.notes ?? "";
  const knowledge = sections.knowledge ?? [];
  const actions = sections.actions ?? [];
  const evals = sections.evals ?? [];
  const training = sections.trainingData;
  const trainingSources = training?.sources ?? [];
  return [
    { id: "what", title: "What it does", visible: true, body: d.body ?? "", summary: d.summary },
    { id: "model", title: "Model", visible: true, node },
    { id: "configuration", title: "Configuration", visible: filled(instructions) || filled(notes), instructions, notes },
    { id: "knowledge", title: "Knowledge", visible: knowledge.length > 0, items: knowledge },
    { id: "actions", title: "Actions", visible: actions.length > 0, items: actions },
    { id: "evals", title: "Eval settings", visible: evals.length > 0, items: evals },
    {
      id: "trainingData",
      title: "Training data",
      visible: filled(training?.description) || trainingSources.length > 0,
      description: training?.description ?? "",
      sources: trainingSources,
    },
    { id: "fineTune", title: "Fine-tune", visible: fineTuneVisible(sections.fineTune), fineTune: sections.fineTune },
    { id: "scores", title: "ButteryAI scores", visible: true },
    { id: "reviews", title: "Reviews", visible: true },
    { id: "discussion", title: "Discussion", visible: true },
    { id: "versions", title: "Version history", visible: d.versions.length > 1, versions: d.versions },
  ];
}

export function httpsHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

const HF_PART = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/;

export function isHFRepo(repo: string | undefined): repo is string {
  if (!repo || repo.includes("..")) return false;
  const parts = repo.split("/");
  return parts.length === 2 && parts.every((p) => HF_PART.test(p));
}

export const hfRepoUrl = (repo: string) => `https://huggingface.co/${repo.split("/").map(encodeURIComponent).join("/")}`;

export const RELATION_LABELS: Record<FineTuneRelation, string> = {
  finetune: "Fine-tune",
  adapter: "Adapter",
  merge: "Merge",
  quantized: "Quantized",
};

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  gemini: "Google Gemini",
  xai: "xAI",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  verda: "Verda",
  deepinfra: "DeepInfra",
  local: "Local",
};

export const providerLabel = (provider: string) => PROVIDER_LABELS[provider] ?? provider;

const VERSION = /^[1-9]\d{0,6}$/;
const MAX_VERSION = 1_000_000;

export function parseVersionParam(raw: string | null): number | null {
  if (!raw || !VERSION.test(raw)) return null;
  const n = Number(raw);
  return n <= MAX_VERSION ? n : null;
}

const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : DATE.format(t);
}
