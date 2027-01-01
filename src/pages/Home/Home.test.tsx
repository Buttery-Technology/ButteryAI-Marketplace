import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { ListingSummary, Page } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { listingSummary, modelEntry, page } from "@/test/fixtures";
import { renderWithApp } from "@/test/render";
import { Home } from "./Home";

const featured = listingSummary({ id: "11111111-1111-4111-8111-111111111111", slug: "featured-one", title: "Featured One" });
const newest = listingSummary({ id: "22222222-2222-4222-8222-222222222222", slug: "newest-one", title: "Newest One" });

type ListQuery = Parameters<Api["listListings"]>[0];

type List = (q?: ListQuery) => Promise<Page<ListingSummary>>;

const browse: List = async (q) => (q?.publisher === "buttery_team" ? page([featured]) : page([newest]));

function homeApi(list: List = browse) {
  const listListings = vi.fn(list);
  const listModels = vi.fn(async () => page([modelEntry()]));
  return { api: fakeApi({ listListings, listModels }), listListings, listModels };
}

describe("Home", () => {
  it("renders the headline", async () => {
    const { api } = homeApi();
    renderWithApp(<Home />, { api });
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("Publish your AI. Use everyone else's.");
    expect(within(h1).getByText("Use everyone else's.").tagName).toBe("EM");
    await screen.findByText("Newest One");
  });

  it("loads featured, newest and models on mount", async () => {
    const { api, listListings, listModels } = homeApi();
    renderWithApp(<Home />, { api });
    expect(await screen.findByText("Featured One")).toBeTruthy();
    expect(await screen.findByText("Newest One")).toBeTruthy();
    expect(await screen.findByText("GPT-5")).toBeTruthy();
    expect(listListings).toHaveBeenCalledWith({ publisher: "buttery_team", sort: "popular", limit: 6 });
    expect(listListings).toHaveBeenCalledWith({ kind: "system", sort: "newest", limit: 12 });
    expect(listModels).toHaveBeenCalledWith({ sort: "popular", limit: 12 });
    expect(screen.getByRole("link", { name: /GPT-5/ }).getAttribute("href")).toBe("/models/openai/gpt-5");
    expect(screen.getByRole("link", { name: /Featured One/ }).getAttribute("href")).toBe("/systems/featured-one");
  });

  it("hides Featured when the publisher has nothing listed", async () => {
    const { api } = homeApi(async (q) => (q?.publisher === "buttery_team" ? page<ListingSummary>([]) : page([newest])));
    renderWithApp(<Home />, { api });
    await screen.findByText("Newest One");
    expect(screen.queryByRole("heading", { name: "Featured" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Newest" })).toBeTruthy();
  });

  it("searches by text and shows results", async () => {
    const hit = listingSummary({ id: "33333333-3333-4333-8333-333333333333", slug: "review-bot", title: "Review Bot" });
    const { api, listListings } = homeApi(async (q) => (q?.q ? page([hit]) : browse(q)));
    const r = renderWithApp(<Home />, { api });
    await screen.findByText("Newest One");
    await r.user.type(screen.getByRole("searchbox", { name: "Search the marketplace" }), "review");
    await r.user.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("Review Bot")).toBeTruthy();
    expect(listListings).toHaveBeenCalledWith({ q: "review", sort: "popular" });
    expect(screen.queryByText("Newest One")).toBeNull();
  });

  it("submits on Enter and returns to browsing when the search is emptied", async () => {
    const { api, listListings } = homeApi();
    const r = renderWithApp(<Home />, { api });
    await screen.findByText("Newest One");
    const box = screen.getByRole("searchbox", { name: "Search the marketplace" });
    await r.user.type(box, "review{Enter}");
    await waitFor(() => expect(listListings).toHaveBeenCalledWith({ q: "review", sort: "popular" }));
    await r.user.clear(box);
    await r.user.type(box, "{Enter}");
    expect(await screen.findByRole("heading", { name: "Newest" })).toBeTruthy();
  });

  it("filters by category and clears the filter on a second click", async () => {
    const { api, listListings } = homeApi();
    const r = renderWithApp(<Home />, { api });
    await screen.findByText("Newest One");
    const chip = screen.getByRole("button", { name: "Contracts" });
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    await r.user.click(chip);
    await waitFor(() => expect(listListings).toHaveBeenCalledWith({ category: "contracts", sort: "popular" }));
    expect(screen.getByRole("button", { name: "Contracts" }).getAttribute("aria-pressed")).toBe("true");
    await r.user.click(screen.getByRole("button", { name: "Contracts" }));
    expect(screen.getByRole("button", { name: "Contracts" }).getAttribute("aria-pressed")).toBe("false");
    expect(await screen.findByRole("heading", { name: "Newest" })).toBeTruthy();
    const searches = listListings.mock.calls.filter(([q]) => q?.category !== undefined);
    expect(searches).toHaveLength(1);
  });

  it("pages through results 24 at a time", async () => {
    const results = (offset: number) =>
      page([listingSummary({ id: `4444444${offset}-4444-4444-8444-444444444444`, slug: `result-${offset}`, title: `Result ${offset}` })], {
        offset,
        limit: 24,
        total: 50,
        hasMore: offset < 24,
      });
    const { api, listListings } = homeApi(async (q) => (q?.q ? results(q.offset ?? 0) : browse(q)));
    const r = renderWithApp(<Home />, { api });
    await screen.findByText("Newest One");
    await r.user.type(screen.getByRole("searchbox", { name: "Search the marketplace" }), "result{Enter}");
    expect(await screen.findByText("Result 0")).toBeTruthy();
    await r.user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Result 24")).toBeTruthy();
    expect(listListings).toHaveBeenCalledWith({ q: "result", sort: "popular", offset: 24 });
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    await r.user.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Result 0")).toBeTruthy();
  });

  it("says so when nothing matches", async () => {
    const { api } = homeApi(async (q) => (q?.q ? page<ListingSummary>([]) : browse(q)));
    const r = renderWithApp(<Home />, { api });
    await screen.findByText("Newest One");
    await r.user.type(screen.getByRole("searchbox", { name: "Search the marketplace" }), "zzz{Enter}");
    expect(await screen.findByText(/Nothing matches/)).toBeTruthy();
  });

  it("shows the mapped message and retries when a call fails", async () => {
    const listListings = vi.fn<List>().mockRejectedValue(new ApiError(429, undefined, "too many"));
    const listModels = vi.fn(async () => page([modelEntry()]));
    const r = renderWithApp(<Home />, { api: fakeApi({ listListings, listModels }) });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Too many requests. Try again in a minute.");
    listListings.mockImplementation(browse);
    await r.user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Newest One")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a failed search with a retry", async () => {
    let fail = true;
    const listListings = vi.fn<List>(async (q) => {
      if (q?.q && fail) throw new ApiError(500, undefined, "boom");
      return browse(q);
    });
    const r = renderWithApp(<Home />, { api: fakeApi({ listListings, listModels: async () => page([modelEntry()]) }) });
    await screen.findByText("Newest One");
    await r.user.type(screen.getByRole("searchbox", { name: "Search the marketplace" }), "x{Enter}");
    expect((await screen.findByRole("alert")).textContent).toContain("Something went wrong on our side");
    fail = false;
    await r.user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
