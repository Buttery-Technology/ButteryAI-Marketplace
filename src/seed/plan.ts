import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { ProfileRequest } from "@/api/types";
import type { SeedFile } from "./validate";

export type { SeedFile };

export const SEED_ORDER: readonly string[] = [
  "contracts-reviewer",
  "support-triage",
  "research-brief",
  "finance-variance-notes",
  "sales-call-prep",
  "code-reviewer",
  "meeting-notes",
  "document-qa",
];

export const SEED_HANDLE = "buttery_team";

export const PROFILE_KEY = `profile:${SEED_HANDLE}`;

export type SeedStep =
  | { kind: "profile" }
  | { kind: "create"; file: SeedFile }
  | { kind: "approve"; slug: string };

export type Existing = Record<string, { id: string; status: string }>;

export type SeedApi = Pick<Api, "putProfile" | "publish" | "actOnListing">;

export type SeedOptions = {
  profile?: ProfileRequest;
  existing?: Existing;
  log?: (line: string) => void;
};

export type SeedResult = { profile: number; created: number; approved: number; alreadyPublic: number; dropped: number };

const lookup = (existing: Existing, key: string) =>
  Object.prototype.hasOwnProperty.call(existing, key) ? existing[key] : undefined;

export function planSeed(files: SeedFile[], existing: Existing): SeedStep[] {
  const lead: SeedStep[] = [];
  const creates: SeedStep[] = [];
  if (!lookup(existing, PROFILE_KEY)) lead.push({ kind: "profile" });
  for (const file of files) {
    const slug = file.listing.slug;
    if (slug === undefined) throw new Error(`${file.file} has no slug`);
    const found = lookup(existing, slug);
    if (!found) creates.push({ kind: "create", file });
    else if (found.status === "inReview") lead.push({ kind: "approve", slug });
  }
  return [...lead, ...creates];
}

export type SeedProbeApi = Pick<Api, "getProfile" | "getListing">;

export type SeedSessionProfile = { id: string; handle: string; status?: string };

export type SeedProbe =
  | { ok: true; existing: Existing; left: { slug: string; status: string }[] }
  | { ok: false; problems: string[] };

const missing = (error: unknown) => error instanceof ApiError && error.status === 404;
const gone = (error: unknown) => error instanceof ApiError && error.status === 410;

export async function probeSeed(files: SeedFile[], api: SeedProbeApi, own: SeedSessionProfile | undefined): Promise<SeedProbe> {
  const existing: Existing = {};

  if (own) {
    if (own.handle !== SEED_HANDLE) {
      return { ok: false, problems: [`This account already has the handle ${own.handle}. Use the ${SEED_HANDLE} account.`] };
    }
    existing[PROFILE_KEY] = { id: own.id, status: own.status ?? "active" };
  } else {
    const taken = await api.getProfile(SEED_HANDLE).then(
      () => true,
      (error: unknown) => {
        if (missing(error)) return false;
        throw error;
      },
    );
    if (taken) return { ok: false, problems: [`The handle ${SEED_HANDLE} belongs to a different account.`] };
  }

  const problems: string[] = [];
  const left: { slug: string; status: string }[] = [];
  for (const { file, listing } of files) {
    const slug = listing.slug;
    if (slug === undefined) throw new Error(`${file} has no slug`);
    let found;
    try {
      found = await api.getListing(slug);
    } catch (error) {
      if (gone(error)) {
        existing[slug] = { id: "", status: "removed" };
        left.push({ slug, status: "removed" });
        continue;
      }
      if (missing(error)) continue;
      throw error;
    }
    if (found.publisher?.handle !== SEED_HANDLE) {
      const owner = found.publisher ? `@${found.publisher.handle}` : "a listing with no publisher";
      problems.push(`Slug collision: ${slug} is held by ${owner}, not @${SEED_HANDLE}. Nothing was written.`);
      continue;
    }
    existing[slug] = { id: found.id, status: found.status };
    if (found.status !== "public" && found.status !== "inReview") left.push({ slug, status: found.status });
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, existing, left };
}

const failure = (error: unknown): string => {
  if (error instanceof ApiError) return `${error.status}${error.code ? ` ${error.code}` : ""}`;
  return error instanceof Error ? error.message : "unknown error";
};

export async function runSeed(steps: SeedStep[], api: SeedApi, opts: SeedOptions = {}): Promise<SeedResult> {
  const log = opts.log ?? (() => undefined);
  const result: SeedResult = { profile: 0, created: 0, approved: 0, alreadyPublic: 0, dropped: 0 };

  let failing: string | undefined;

  const approve = async (id: string, slug: string): Promise<void> => {
    failing = `approve  ${slug}`;
    try {
      await api.actOnListing(id, { action: "approve" });
      result.approved += 1;
      log(`approve  ${slug}  public`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === "LISTING_NOT_EDITABLE") {
        result.alreadyPublic += 1;
        log(`approve  ${slug}  already public`);
        return;
      }
      throw error;
    }
  };

  for (const step of steps) {
    failing = undefined;
    let label: string;
    switch (step.kind) {
      case "profile":
        label = `profile  ${opts.profile?.handle ?? ""}`;
        break;
      case "create":
        label = `create   ${step.file.listing.slug ?? step.file.file}`;
        break;
      case "approve":
        label = `approve  ${step.slug}`;
        break;
    }
    try {
      if (step.kind === "profile") {
        if (!opts.profile) throw new Error("profile step needs a profile to send");
        await api.putProfile(opts.profile);
        result.profile += 1;
        log(`${label}  saved`);
      } else if (step.kind === "create") {
        const { listing, dropped } = await api.publish(step.file.listing);
        result.created += 1;
        result.dropped += dropped.length;
        const note = dropped.length > 0 ? `  (dropped: ${dropped.map((d) => d.path).join(", ")})` : "";
        log(`${label}  ${listing.status}${note}`);
        if (listing.status === "inReview") await approve(listing.id, step.file.listing.slug ?? step.file.file);
        else if (listing.status !== "public") throw new Error(`created with unexpected status ${listing.status}`);
      } else {
        const found = opts.existing ? lookup(opts.existing, step.slug) : undefined;
        if (!found) throw new Error("no listing id to approve");
        await approve(found.id, step.slug);
      }
    } catch (error) {
      log(`${failing ?? label}  failed: ${failure(error)}`);
      throw error;
    }
  }

  return result;
}
