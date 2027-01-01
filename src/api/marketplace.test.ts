import { describe, expect, it } from "vitest";
import type { Client, Query } from "./client";
import { makeApi, type Api } from "./marketplace";

type Call = { verb: string; path: string; query?: Query; body?: unknown };

const recorder = () => {
  const calls: Call[] = [];
  const client: Client = {
    get: async <T,>(path: string, query?: Query) => {
      calls.push({ verb: "GET", path, query });
      return {} as T;
    },
    send: async <T,>(verb: string, path: string, body?: unknown) => {
      calls.push({ verb, path, body });
      return {} as T;
    },
    blockedUntil: () => 0,
  };
  return { calls, api: makeApi(client) };
};

type Row = [string, (a: Api) => Promise<unknown>, string, string, Query?, unknown?];

const rows: Row[] = [
  ["listListings", (a) => a.listListings({ q: "x", sort: "newest", limit: 6 }), "GET", "/marketplace/listings", { q: "x", sort: "newest", limit: 6 }],
  ["getListing", (a) => a.getListing("a/b"), "GET", "/marketplace/listings/a%2Fb"],
  ["getVersion", (a) => a.getVersion("ID1", 3), "GET", "/marketplace/listings/ID1/versions/3"],
  ["listReviews", (a) => a.listReviews("slug/x", { offset: 10, limit: 10 }), "GET", "/marketplace/listings/slug%2Fx/reviews", { offset: 10, limit: 10 }],
  ["listComments", (a) => a.listComments("ID1", { limit: 20 }), "GET", "/marketplace/listings/ID1/comments", { limit: 20 }],
  ["getProfile", (a) => a.getProfile("kim_1"), "GET", "/marketplace/profiles/kim_1"],
  ["listProfileReviews", (a) => a.listProfileReviews("kim_1", { offset: 20 }), "GET", "/marketplace/profiles/kim_1/reviews", { offset: 20 }],
  ["listModels", (a) => a.listModels({ provider: "openai", q: "gpt", sort: "popular", limit: 12 }), "GET", "/marketplace/models", { provider: "openai", q: "gpt", sort: "popular", limit: 12 }],
  ["getHF", (a) => a.getHF("meta-llama", "Llama-3.1-8B"), "GET", "/marketplace/hf/meta-llama/Llama-3.1-8B"],
  ["exportAll", (a) => a.exportAll(), "GET", "/marketplace/export"],
  ["getManifest", (a) => a.getManifest("ID1", 2), "GET", "/marketplace/manifest/ID1/2"],
  ["me", (a) => a.me(), "GET", "/marketplace/me"],
  ["putProfile", (a) => a.putProfile({ handle: "kim_1", displayName: "Kim", acceptContentPolicy: true }), "PUT", "/marketplace/profile", undefined, { handle: "kim_1", displayName: "Kim", acceptContentPolicy: true }],
  ["myListings", (a) => a.myListings({ offset: 24 }), "GET", "/marketplace/me/listings", { offset: 24 }],
  ["myFavorites", (a) => a.myFavorites(), "GET", "/marketplace/me/favorites"],
  ["myReviews", (a) => a.myReviews({ limit: 5 }), "GET", "/marketplace/me/reviews", { limit: 5 }],
  ["validateManifest", (a) => a.validateManifest({ manifestVersion: 1, nodes: [] }), "POST", "/marketplace/manifest/validate", undefined, { manifest: { manifestVersion: 1, nodes: [] } }],
  ["importNode", (a) => a.importNode({ name: "n" }), "POST", "/marketplace/manifest/import", undefined, { node: { name: "n" } }],
  ["publish", (a) => a.publish({ title: "T", summary: "S", body: "", categories: [] }), "POST", "/marketplace/listings", undefined, { title: "T", summary: "S", body: "", categories: [] }],
  ["updateListing", (a) => a.updateListing("a/b", { title: "T", summary: "S", body: "", categories: [] }), "PUT", "/marketplace/listings/a%2Fb", undefined, { title: "T", summary: "S", body: "", categories: [] }],
  ["deleteListing", (a) => a.deleteListing("ID1"), "DELETE", "/marketplace/listings/ID1"],
  ["postReview", (a) => a.postReview("ID1", { rating: 4, whereUsed: "w", howItWent: "h" }), "POST", "/marketplace/listings/ID1/reviews", undefined, { rating: 4, whereUsed: "w", howItWent: "h" }],
  ["putReview", (a) => a.putReview("R1", { whereUsed: "w", howItWent: "h" }), "PUT", "/marketplace/reviews/R1", undefined, { whereUsed: "w", howItWent: "h" }],
  ["deleteReview", (a) => a.deleteReview("R1"), "DELETE", "/marketplace/reviews/R1"],
  ["postComment", (a) => a.postComment("ID1", { body: "b", parentID: "C1" }), "POST", "/marketplace/listings/ID1/comments", undefined, { body: "b", parentID: "C1" }],
  ["deleteComment", (a) => a.deleteComment("C1"), "DELETE", "/marketplace/comments/C1"],
  ["favorite", (a) => a.favorite("ID1"), "PUT", "/marketplace/listings/ID1/favorite"],
  ["unfavorite", (a) => a.unfavorite("ID1"), "DELETE", "/marketplace/listings/ID1/favorite"],
  ["postFeedback", (a) => a.postFeedback("ID1", { body: "b" }), "POST", "/marketplace/listings/ID1/feedback", undefined, { body: "b" }],
  ["getFeedback", (a) => a.getFeedback("ID1", { offset: 0, limit: 20 }), "GET", "/marketplace/listings/ID1/feedback", { offset: 0, limit: 20 }],
  ["report", (a) => a.report({ targetType: "listing", targetID: "ID1", reason: "spam", note: "n" }), "POST", "/marketplace/reports", undefined, { targetType: "listing", targetID: "ID1", reason: "spam", note: "n" }],
  ["recordAdd", (a) => a.recordAdd("ID1", 2), "POST", "/marketplace/listings/ID1/adds", undefined, { version: 2 }],
  ["staffListings", (a) => a.staffListings({ status: "inReview", limit: 1 }), "GET", "/marketplace/staff/listings", { status: "inReview", limit: 1 }],
  ["staffReports", (a) => a.staffReports({ status: "open" }), "GET", "/marketplace/staff/reports", { status: "open" }],
  ["staffActions", (a) => a.staffActions({ offset: 25 }), "GET", "/marketplace/staff/actions", { offset: 25 }],
  ["actOnListing", (a) => a.actOnListing("ID1", { action: "approve", note: "ok" }), "POST", "/marketplace/staff/listings/ID1/actions", undefined, { action: "approve", note: "ok" }],
  ["actOnReview", (a) => a.actOnReview("R1", { action: "hide" }), "POST", "/marketplace/staff/reviews/R1/actions", undefined, { action: "hide" }],
  ["actOnComment", (a) => a.actOnComment("C1", { action: "remove" }), "POST", "/marketplace/staff/comments/C1/actions", undefined, { action: "remove" }],
  ["actOnProfile", (a) => a.actOnProfile("bad_user", { action: "suspend" }), "POST", "/marketplace/staff/profiles/bad_user/actions", undefined, { action: "suspend" }],
  ["actOnReport", (a) => a.actOnReport("P1", { action: "dismiss", note: "dupe" }), "POST", "/marketplace/staff/reports/P1/actions", undefined, { action: "dismiss", note: "dupe" }],
];

describe("makeApi", () => {
  it.each(rows)("%s", async (_name, call, verb, path, query, body) => {
    const { calls, api } = recorder();
    await call(api);
    expect(calls).toHaveLength(1);
    expect(calls[0].verb).toBe(verb);
    expect(calls[0].path).toBe(path);
    if (verb === "GET") expect(calls[0].query).toEqual(query);
    else expect(calls[0].body).toEqual(body);
  });
  it("has one row per method", () => {
    const { api } = recorder();
    expect(Object.keys(api).length).toBe(40);
    expect(new Set(rows.map((r) => r[0]))).toEqual(new Set(Object.keys(api)));
  });
  it("encodes path segments", async () => {
    const { calls, api } = recorder();
    await api.getHF("o w", "r?x");
    await api.getProfile("a/b");
    await api.actOnProfile("x#y", { action: "unsuspend" });
    expect(calls.map((c) => c.path)).toEqual([
      "/marketplace/hf/o%20w/r%3Fx",
      "/marketplace/profiles/a%2Fb",
      "/marketplace/staff/profiles/x%23y/actions",
    ]);
  });
});
