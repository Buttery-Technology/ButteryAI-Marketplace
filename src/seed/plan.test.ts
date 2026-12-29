import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import type { ListingAction, ProfileRequest, PublishRequest, PublishResponse, StaffActionRequest } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { listingDetail, listingSummary, profile as profileFixture, profileRef } from "@/test/fixtures";
import { PROFILE_KEY, planSeed, probeSeed, runSeed, SEED_ORDER, type SeedStep } from "./plan";
import type { SeedFile } from "./validate";

const listingFor = (slug: string): PublishRequest => ({
  slug,
  title: slug,
  summary: "Does one thing.",
  body: "",
  categories: ["research"],
});

const files = (): SeedFile[] => SEED_ORDER.map((slug) => ({ file: `${slug}.json`, listing: listingFor(slug) }));

const profileRequest: ProfileRequest = { handle: "buttery_team", displayName: "Buttery Team", acceptContentPolicy: true };
const haveProfile = { [PROFILE_KEY]: { id: "profile-id", status: "active" } };
const kinds = (steps: SeedStep[]) => steps.map((s) => s.kind);
const slugOf = (s: SeedStep) => (s.kind === "create" ? s.file.listing.slug : s.kind === "approve" ? s.slug : undefined);

describe("planSeed", () => {
  it("creates all eight when everything is missing, profile first, never approving", () => {
    const steps = planSeed(files(), {});
    expect(kinds(steps)).toEqual(["profile", ...Array(8).fill("create")]);
    expect(steps.slice(1).map(slugOf)).toEqual([...SEED_ORDER]);
  });

  it("makes eight creates and no approve when only the listings are missing", () => {
    const steps = planSeed(files(), haveProfile);
    expect(kinds(steps)).toEqual(Array(8).fill("create"));
  });

  it("does nothing when the profile and every listing are public", () => {
    const existing = Object.fromEntries(SEED_ORDER.map((s) => [s, { id: `id-${s}`, status: "public" }]));
    expect(planSeed(files(), { ...haveProfile, ...existing })).toEqual([]);
  });

  it("approves an existing in-review first listing before the seven creates", () => {
    const existing = { ...haveProfile, [SEED_ORDER[0]]: { id: "id-1", status: "inReview" } };
    const steps = planSeed(files(), existing);
    expect(kinds(steps)).toEqual(["approve", ...Array(7).fill("create")]);
    expect(steps[0]).toEqual({ kind: "approve", slug: SEED_ORDER[0] });
    expect(steps.slice(1).map(slugOf)).toEqual(SEED_ORDER.slice(1));
  });

  it("puts every approve ahead of every create", () => {
    const existing = {
      ...haveProfile,
      [SEED_ORDER[2]]: { id: "id-3", status: "inReview" },
      [SEED_ORDER[4]]: { id: "id-5", status: "inReview" },
    };
    const k = kinds(planSeed(files(), existing));
    expect(k.lastIndexOf("approve")).toBeLessThan(k.indexOf("create"));
    expect(k.filter((x) => x === "approve")).toHaveLength(2);
    expect(k.filter((x) => x === "create")).toHaveLength(6);
  });

  it("creates only the missing ones when some are public", () => {
    const existing = {
      ...haveProfile,
      [SEED_ORDER[0]]: { id: "id-1", status: "public" },
      [SEED_ORDER[1]]: { id: "id-2", status: "public" },
    };
    const steps = planSeed(files(), existing);
    expect(steps.map(slugOf)).toEqual(SEED_ORDER.slice(2));
    expect(kinds(steps)).toEqual(Array(6).fill("create"));
  });

  it("leaves hidden, removed and draft listings alone", () => {
    const existing = {
      ...haveProfile,
      [SEED_ORDER[0]]: { id: "id-1", status: "hidden" },
      [SEED_ORDER[1]]: { id: "id-2", status: "removed" },
      [SEED_ORDER[2]]: { id: "id-3", status: "draft" },
    };
    expect(planSeed(files(), existing).map(slugOf)).toEqual(SEED_ORDER.slice(3));
  });
});

const detail = (slug: string, id: string, status: "inReview" | "public") =>
  listingDetail({ id, slug, status });

type Calls = string[];

const harness = (opts: {
  statuses?: ("inReview" | "public")[];
  approve?: (id: string) => Promise<unknown>;
  dropped?: PublishResponse["dropped"];
}) => {
  const calls: Calls = [];
  let n = 0;
  const api = fakeApi({
    putProfile: async (body) => {
      calls.push(`profile:${body.handle}`);
      return profileFixture({ handle: body.handle });
    },
    publish: async (body) => {
      const status = opts.statuses?.[n] ?? "public";
      n += 1;
      calls.push(`create:${body.slug}`);
      return { listing: detail(body.slug ?? "", `id-${n}`, status), dropped: opts.dropped ?? [] };
    },
    actOnListing: async (id: string, body: StaffActionRequest<ListingAction>) => {
      calls.push(`${body.action}:${id}`);
      if (opts.approve) await opts.approve(id);
      return listingSummary({ id, status: "public" });
    },
  });
  return { api, calls };
};

const createSteps = (): SeedStep[] => files().map((file) => ({ kind: "create", file }));

describe("runSeed", () => {
  it("firstCreateInReviewIsApprovedOnce: approves create 1 once, before create 2", async () => {
    const { api, calls } = harness({ statuses: ["inReview"] });
    await runSeed(createSteps(), api, {});
    expect(calls.filter((c) => c.startsWith("approve:"))).toEqual(["approve:id-1"]);
    expect(calls.slice(0, 3)).toEqual([`create:${SEED_ORDER[0]}`, "approve:id-1", `create:${SEED_ORDER[1]}`]);
  });

  it("laterListingsPublicSendNoApprove: eight creates and one approve in all", async () => {
    const { api, calls } = harness({ statuses: ["inReview"] });
    const result = await runSeed(createSteps(), api, {});
    expect(calls.filter((c) => c.startsWith("create:"))).toHaveLength(8);
    expect(calls.filter((c) => c.startsWith("approve:"))).toHaveLength(1);
    expect(result).toMatchObject({ created: 8, approved: 1, alreadyPublic: 0 });
  });

  it("creates in the seed order, one at a time", async () => {
    let inFlight = 0;
    let peak = 0;
    const seen: string[] = [];
    const api = fakeApi({
      publish: async (body) => {
        seen.push(body.slug ?? "");
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 1));
        inFlight -= 1;
        return { listing: detail(body.slug ?? "", `id-${body.slug}`, "public"), dropped: [] };
      },
    });
    await runSeed(createSteps(), api, {});
    expect(peak).toBe(1);
    expect(seen).toEqual([...SEED_ORDER]);
  });

  it("approve409IsAlreadyPublic: continues and counts it", async () => {
    const { api, calls } = harness({
      statuses: ["inReview"],
      approve: async () => {
        throw new ApiError(409, "LISTING_NOT_EDITABLE", "This listing can't be edited right now.");
      },
    });
    const result = await runSeed(createSteps(), api, {});
    expect(calls.filter((c) => c.startsWith("create:"))).toHaveLength(8);
    expect(result).toMatchObject({ created: 8, approved: 0, alreadyPublic: 1 });
  });

  it("stops on any other approve error", async () => {
    const { api, calls } = harness({
      statuses: ["inReview"],
      approve: async () => {
        throw new ApiError(500, undefined, "Request failed (500)");
      },
    });
    await expect(runSeed(createSteps(), api, {})).rejects.toMatchObject({ status: 500 });
    expect(calls).toEqual([`create:${SEED_ORDER[0]}`, "approve:id-1"]);
  });

  it("names the approve as the step that failed", async () => {
    const { api } = harness({
      statuses: ["inReview"],
      approve: async () => {
        throw new ApiError(500, "BOOM", "Request failed (500)");
      },
    });
    const lines: string[] = [];
    await expect(runSeed(createSteps(), api, { log: (line) => lines.push(line) })).rejects.toMatchObject({ status: 500 });
    expect(lines).toEqual([
      `create   ${SEED_ORDER[0]}  inReview`,
      `approve  ${SEED_ORDER[0]}  failed: 500 BOOM`,
    ]);
  });

  it("stops on a 409 that is not LISTING_NOT_EDITABLE", async () => {
    const { api, calls } = harness({
      statuses: ["inReview"],
      approve: async () => {
        throw new ApiError(409, "CONCURRENT_EDIT", "Someone saved a change.");
      },
    });
    await expect(runSeed(createSteps(), api, {})).rejects.toMatchObject({ code: "CONCURRENT_EDIT" });
    expect(calls).toHaveLength(2);
  });

  it("stops when a create fails", async () => {
    const calls: Calls = [];
    const api = fakeApi({
      publish: async (body) => {
        calls.push(`create:${body.slug}`);
        throw new ApiError(422, "VALIDATION_FAILED", "Some fields need a fix before this can be saved.");
      },
    });
    await expect(runSeed(createSteps(), api, {})).rejects.toMatchObject({ status: 422 });
    expect(calls).toHaveLength(1);
  });

  it("stops when a create returns a status it does not know", async () => {
    const calls: Calls = [];
    const api = fakeApi({
      publish: async (body) => {
        calls.push(`create:${body.slug}`);
        return { listing: listingDetail({ id: "id-x", slug: body.slug, status: "hidden" }), dropped: [] };
      },
    });
    await expect(runSeed(createSteps(), api, {})).rejects.toThrow(/hidden/);
    expect(calls).toHaveLength(1);
  });

  it("sends the profile first, then the listings", async () => {
    const { api, calls } = harness({});
    await runSeed([{ kind: "profile" }, ...createSteps()], api, { profile: profileRequest });
    expect(calls[0]).toBe("profile:buttery_team");
    expect(calls).toHaveLength(9);
  });

  it("refuses a profile step with no profile to send", async () => {
    const { api, calls } = harness({});
    await expect(runSeed([{ kind: "profile" }], api, {})).rejects.toThrow(/profile/);
    expect(calls).toEqual([]);
  });

  it("approves an existing in-review listing by the id it was probed with", async () => {
    const { api, calls } = harness({});
    const existing = { [SEED_ORDER[0]]: { id: "probed-id", status: "inReview" } };
    const result = await runSeed([{ kind: "approve", slug: SEED_ORDER[0] }], api, { existing });
    expect(calls).toEqual(["approve:probed-id"]);
    expect(result.approved).toBe(1);
  });

  it("treats a 409 on an existing approve as already public", async () => {
    const { api } = harness({
      approve: async () => {
        throw new ApiError(409, "LISTING_NOT_EDITABLE", "This listing can't be edited right now.");
      },
    });
    const existing = { [SEED_ORDER[0]]: { id: "probed-id", status: "inReview" } };
    const result = await runSeed([{ kind: "approve", slug: SEED_ORDER[0] }], api, { existing });
    expect(result).toMatchObject({ approved: 0, alreadyPublic: 1 });
  });

  it("logs one line per step and never the request body", async () => {
    const { api } = harness({ statuses: ["inReview"] });
    const lines: string[] = [];
    await runSeed(createSteps(), api, { log: (l) => lines.push(l) });
    expect(lines).toHaveLength(9);
    expect(lines[0]).toContain(SEED_ORDER[0]);
    expect(lines[0]).toContain("inReview");
    expect(lines[1]).toContain("approve");
    expect(lines.join("\n")).not.toContain("Does one thing.");
  });

  it("reports fields the server dropped", async () => {
    const { api } = harness({ dropped: [{ path: "manifest.nodes[0].features", reason: "UNKNOWN" }] });
    const lines: string[] = [];
    const result = await runSeed(createSteps().slice(0, 1), api, { log: (l) => lines.push(l) });
    expect(result.dropped).toBe(1);
    expect(lines[0]).toContain("manifest.nodes[0].features");
  });
});

describe("probeSeed", () => {
  const own = { id: "profile-id", handle: "buttery_team" };
  const held = (publisher: string | undefined, status = "public") =>
    listingDetail({ id: `held-${status}`, status: status as never, ...(publisher ? { publisher: profileRef({ handle: publisher }) } : { publisher: undefined }) });

  const probeApi = (listings: Record<string, () => ReturnType<typeof listingDetail>> = {}, profileCall?: () => Promise<unknown>) => {
    const calls: string[] = [];
    const api = fakeApi({
      getListing: async (slug) => {
        calls.push(`listing:${slug}`);
        const make = listings[slug];
        if (!make) throw new ApiError(404, "NOT_FOUND", "No such listing.");
        return make();
      },
      getProfile: async (handle) => {
        calls.push(`profile:${handle}`);
        if (!profileCall) throw new ApiError(404, "NOT_FOUND", "No such profile.");
        return profileCall() as never;
      },
    });
    return { api, calls };
  };

  it("stops on a foreign in-review listing under a seed slug and names the slug and its owner", async () => {
    const { api } = probeApi({ [SEED_ORDER[5]]: () => held("someone_else", "inReview") });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain(SEED_ORDER[5]);
    expect(result.problems[0]).toContain("@someone_else");
  });

  it("stops on a foreign public listing instead of treating it as done", async () => {
    const { api } = probeApi({ [SEED_ORDER[0]]: () => held("someone_else", "public") });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]).toContain(SEED_ORDER[0]);
    expect(result.problems[0]).toContain("@someone_else");
  });

  it("stops on a foreign listing in any other status", async () => {
    for (const status of ["hidden", "draft"]) {
      const { api } = probeApi({ [SEED_ORDER[1]]: () => held("someone_else", status) });
      const result = await probeSeed(files(), api, own);
      expect(result.ok).toBe(false);
    }
  });

  it("stops on a listing that has no publisher", async () => {
    const { api } = probeApi({ [SEED_ORDER[2]]: () => held(undefined) });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]).toContain(SEED_ORDER[2]);
    expect(result.problems[0]).toContain("no publisher");
  });

  it("treats a handle that differs only in case as another publisher", async () => {
    const { api } = probeApi({ [SEED_ORDER[3]]: () => held("Buttery_Team", "inReview") });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(false);
  });

  it("reports every collision, and returns no listing ids when any exist", async () => {
    const { api } = probeApi({
      [SEED_ORDER[0]]: () => held("buttery_team", "inReview"),
      [SEED_ORDER[4]]: () => held("someone_else", "inReview"),
      [SEED_ORDER[6]]: () => held("third_party", "public"),
    });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toHaveLength(2);
    expect(result.problems.join("\n")).toContain(SEED_ORDER[4]);
    expect(result.problems.join("\n")).toContain(SEED_ORDER[6]);
    expect("existing" in result).toBe(false);
  });

  it("keeps its own in-review listing for approval", async () => {
    const { api } = probeApi({ [SEED_ORDER[0]]: () => held("buttery_team", "inReview") });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.existing[SEED_ORDER[0]]).toEqual({ id: "held-inReview", status: "inReview" });
    expect(kinds(planSeed(files(), result.existing))).toEqual(["approve", ...Array(7).fill("create")]);
  });

  it("skips its own public listing", async () => {
    const listings = Object.fromEntries(SEED_ORDER.map((slug) => [slug, () => held("buttery_team", "public")]));
    const { api } = probeApi(listings);
    const result = await probeSeed(files(), api, { ...own, status: "active" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(planSeed(files(), result.existing)).toEqual([]);
  });

  it("leaves its own hidden listing alone and says so", async () => {
    const { api } = probeApi({ [SEED_ORDER[1]]: () => held("buttery_team", "hidden") });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.left).toEqual([{ slug: SEED_ORDER[1], status: "hidden" }]);
    expect(planSeed(files(), result.existing).map(slugOf)).not.toContain(SEED_ORDER[1]);
  });

  it("records a 410 as removed and leaves it alone", async () => {
    const calls: string[] = [];
    const api = fakeApi({
      getListing: async (slug) => {
        calls.push(slug);
        if (slug === SEED_ORDER[2]) throw new ApiError(410, "LISTING_REMOVED", "This listing was removed.");
        throw new ApiError(404, "NOT_FOUND", "No such listing.");
      },
      getProfile: async () => {
        throw new ApiError(404, "NOT_FOUND", "No such profile.");
      },
    });
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.existing[SEED_ORDER[2]]).toEqual({ id: "", status: "removed" });
    expect(result.left).toEqual([{ slug: SEED_ORDER[2], status: "removed" }]);
  });

  it("records a 404 as missing and probes the slugs in seed order", async () => {
    const { api, calls } = probeApi();
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.existing)).toEqual([PROFILE_KEY]);
    expect(calls).toEqual(SEED_ORDER.map((s) => `listing:${s}`));
  });

  it("rethrows any other error from a listing probe", async () => {
    for (const status of [0, 401, 429, 500]) {
      const api = fakeApi({
        getListing: async () => {
          throw new ApiError(status, undefined, "Request failed");
        },
      });
      await expect(probeSeed(files(), api, own)).rejects.toMatchObject({ status });
    }
  });

  it("stops when the session profile has another handle, without probing any listing", async () => {
    const { api, calls } = probeApi();
    const result = await probeSeed(files(), api, { id: "p2", handle: "someone_else" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]).toContain("someone_else");
    expect(calls).toEqual([]);
  });

  it("takes the session's buttery_team profile as the existing profile", async () => {
    const { api, calls } = probeApi();
    const result = await probeSeed(files(), api, { ...own, status: "suspended" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.existing[PROFILE_KEY]).toEqual({ id: "profile-id", status: "suspended" });
    expect(calls.some((c) => c.startsWith("profile:"))).toBe(false);
  });

  it("defaults the existing profile's status to active", async () => {
    const { api } = probeApi();
    const result = await probeSeed(files(), api, own);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.existing[PROFILE_KEY]).toEqual({ id: "profile-id", status: "active" });
  });

  it("stops when the session has no profile and the handle belongs to another account", async () => {
    const { api, calls } = probeApi({}, async () => profileFixture());
    const result = await probeSeed(files(), api, undefined);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]).toContain("buttery_team");
    expect(calls).toEqual(["profile:buttery_team"]);
  });

  it("plans the profile step when the session has none and the handle is free", async () => {
    const { api } = probeApi();
    const result = await probeSeed(files(), api, undefined);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(PROFILE_KEY in result.existing).toBe(false);
    expect(kinds(planSeed(files(), result.existing))).toEqual(["profile", ...Array(8).fill("create")]);
  });

  it("rethrows any other error from the handle lookup", async () => {
    const { api } = probeApi({}, async () => {
      throw new ApiError(500, undefined, "Request failed");
    });
    await expect(probeSeed(files(), api, undefined)).rejects.toMatchObject({ status: 500 });
  });
});
