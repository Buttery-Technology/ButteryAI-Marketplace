import type { ExportResponse, ProfileRef } from "@/api/types";
import { CATEGORIES, categoryLabel } from "@/lib/categories";
import { hfPath, modelPath, profilePath, systemPath } from "@/lib/routes";
import { escapeHtml } from "./escape";
import { isSafeHandle, isSafeModelId, isSafeRepoId, isSafeSlug } from "./safe";

export type PagePlan = {
  file: string;
  path: string;
  title: string;
  description: string;
  image: string;
  bodyHtml: string;
};

const SITE_NAME = "ButteryAI Marketplace";
const DEFAULT_DESCRIPTION = "Publish your AI. Use everyone else's.";

const text = (v: unknown): string => (typeof v === "string" ? v : "");

const descriptionOf = (summary: unknown): string => text(summary).replace(/\s+/g, " ").trim() || DEFAULT_DESCRIPTION;

const imageFor = (origin: string, categories: readonly string[] | undefined): string => {
  const hit = categories?.find((c) => CATEGORIES.includes(c));
  return `${origin}/share/${hit ?? "default"}.png`;
};

const bodyFor = (name: string, summary: string, publisher?: ProfileRef, categories?: readonly string[]): string => {
  const parts = [`<h1>${escapeHtml(name)}</h1>`];
  if (summary.trim()) parts.push(`<p>${escapeHtml(summary)}</p>`);
  if (publisher && isSafeHandle(publisher.handle)) {
    const label = text(publisher.displayName) || `@${publisher.handle}`;
    parts.push(`<p>By <a href="${escapeHtml(profilePath(publisher.handle))}">${escapeHtml(label)}</a></p>`);
  }
  if (categories?.length) parts.push(`<ul>${categories.map((c) => `<li>${escapeHtml(categoryLabel(c))}</li>`).join("")}</ul>`);
  return `<main>${parts.join("")}</main>`;
};

export function planPages(data: ExportResponse, siteOrigin: string): PagePlan[] {
  const origin = siteOrigin.replace(/\/+$/, "");
  const pages = new Map<string, PagePlan>();
  const add = (page: PagePlan) => {
    if (!pages.has(page.file)) pages.set(page.file, page);
  };

  for (const l of data.listings ?? []) {
    if (l.status !== "public" || l.kind !== "system" || !l.slug || !isSafeSlug(l.slug)) continue;
    const name = text(l.title);
    add({
      file: `systems/${l.slug}.html`,
      path: systemPath(l.slug),
      title: `${name} · ${SITE_NAME}`,
      description: descriptionOf(l.summary),
      image: imageFor(origin, l.categories),
      bodyHtml: bodyFor(name, text(l.summary), l.publisher, l.categories),
    });
  }

  for (const m of data.models ?? []) {
    if (m.listing?.status !== "public") continue;
    if (!isSafeModelId(m.provider) || m.provider.includes("/") || !isSafeModelId(m.modelId)) continue;
    const name = text(m.name) || m.modelId;
    const categories = m.listing.categories?.length ? m.listing.categories : m.categories;
    add({
      file: `models/${m.provider}/${m.modelId}.html`,
      path: modelPath(m.provider, m.modelId),
      title: `${name} · ${SITE_NAME}`,
      description: descriptionOf(m.listing.summary),
      image: imageFor(origin, categories),
      bodyHtml: bodyFor(name, text(m.listing.summary), m.listing.publisher, categories),
    });
  }

  for (const h of data.hfModels ?? []) {
    const repoID = h.info?.repoID;
    if (h.listing?.status !== "public" || !isSafeRepoId(repoID)) continue;
    add({
      file: `models/hf/${repoID}.html`,
      path: hfPath(repoID),
      title: `${repoID} · ${SITE_NAME}`,
      description: descriptionOf(h.listing.summary),
      image: imageFor(origin, h.listing.categories),
      bodyHtml: bodyFor(repoID, text(h.listing.summary), h.listing.publisher, h.listing.categories),
    });
  }

  for (const { profile } of data.profiles ?? []) {
    if (profile?.status === "suspended" || !isSafeHandle(profile?.handle)) continue;
    const name = text(profile.displayName) || `@${profile.handle}`;
    add({
      file: `@${profile.handle}.html`,
      path: profilePath(profile.handle),
      title: `${name} · ${SITE_NAME}`,
      description: descriptionOf(profile.bio),
      image: `${origin}/share/default.png`,
      bodyHtml: bodyFor(name, text(profile.bio)),
    });
  }

  return [...pages.values()];
}
