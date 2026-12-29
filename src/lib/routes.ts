import type { ListingSummary } from "@/api/types";

const seg = encodeURIComponent;
const HANDLE = /^@([a-z][a-z0-9_]{2,29})$/;
const REPO = /^[^/\s]+\/[^/\s]+$/;

export const systemPath = (slug: string) => `/systems/${seg(slug)}`;

export const editSystemPath = (slug: string) => `${systemPath(slug)}/edit`;

export const modelPath = (provider: string, modelId: string) =>
  `/models/${seg(provider)}/${modelId.split("/").map(seg).join("/")}`;

export const hfPath = (repoID: string) => `/models/hf/${repoID.split("/").map(seg).join("/")}`;

export const profilePath = (handle: string) => `/@${seg(handle)}`;

export const parseAtHandle = (s: string | undefined): string | null => HANDLE.exec(s ?? "")?.[1] ?? null;

export function listingPath(l: Pick<ListingSummary, "id" | "slug" | "kind" | "title" | "provider" | "model">): string {
  if (l.kind === "model" && l.provider && l.model) return modelPath(l.provider, l.model);
  if (l.kind === "hfModel") {
    const repo = l.model ?? l.title;
    if (REPO.test(repo)) return hfPath(repo);
  }
  return systemPath(l.slug ?? l.id);
}
