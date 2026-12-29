import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingSummary, page, profile, review } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { Profile } from "./Profile";

function profileApi(over: Partial<Api> = {}) {
  const getProfile = vi.fn(async () => profile({ handle: "kim_1", displayName: "Kim Lee", bio: "I review contracts." }));
  const listListings = vi.fn(async () =>
    page([listingSummary({ title: "Contract Reviewer" }), listingSummary({ id: IDS.listing2, slug: "nda-checker", title: "NDA Checker" })]),
  );
  const listProfileReviews = vi.fn(async () => page([review()]));
  return { api: fakeApi({ getProfile, listListings, listProfileReviews, ...over }), getProfile, listListings, listProfileReviews };
}

const renderProfile = (api: Api, session = signedOut) => renderWithApp(<Profile handle="kim_1" />, { api, session, route: "/@kim_1" });

describe("Profile", () => {
  it("shows the person, their systems and their reviews", async () => {
    const { api, getProfile, listListings, listProfileReviews } = profileApi();
    renderProfile(api);
    expect((await screen.findByRole("heading", { level: 1, name: "Kim Lee" })).textContent).toBe("Kim Lee");
    expect(screen.getByText("@kim_1")).toBeTruthy();
    expect(screen.getByText("I review contracts.")).toBeTruthy();
    expect(getProfile).toHaveBeenCalledWith("kim_1");
    expect(listListings).toHaveBeenCalledWith({ publisher: "kim_1" });
    expect(listProfileReviews).toHaveBeenCalledWith("kim_1", undefined);
    const systems = await screen.findByRole("list", { name: "Systems" });
    expect(within(systems).getByRole("link", { name: /Contract Reviewer/ }).getAttribute("href")).toBe("/systems/contract-reviewer");
    expect(within(systems).getByRole("link", { name: /NDA Checker/ })).toBeTruthy();
    expect(await screen.findByText("Caught two auto-renewal clauses.")).toBeTruthy();
    expect(screen.getByText("Rated 4 of 5")).toBeTruthy();
  });

  it("pages through systems", async () => {
    const listListings = vi.fn(async (q?: { offset?: number }) =>
      q?.offset
        ? page([listingSummary({ title: "Second Page" })], { offset: 12, limit: 12, total: 13, hasMore: false })
        : page([listingSummary({ title: "First Page" })], { offset: 0, limit: 12, total: 13, hasMore: true }),
    );
    const { api } = profileApi({ listListings });
    const { user } = renderProfile(api);
    await screen.findByRole("link", { name: /First Page/ });
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("link", { name: /Second Page/ })).toBeTruthy();
    expect(listListings).toHaveBeenLastCalledWith({ publisher: "kim_1", offset: 12 });
  });

  it("says so when there is nothing yet", async () => {
    const { api } = profileApi({
      listListings: vi.fn(async () => page([])),
      listProfileReviews: vi.fn(async () => page([])),
    });
    renderProfile(api);
    expect(await screen.findByText("No systems yet.")).toBeTruthy();
    expect(await screen.findByText("No reviews yet.")).toBeTruthy();
  });

  it("shows a suspended line and skips the lists", async () => {
    const { api, listListings, listProfileReviews } = profileApi({
      getProfile: vi.fn(async () => profile({ handle: "kim_1", bio: "Hidden while suspended.", status: "suspended" })),
    });
    renderProfile(api);
    expect(await screen.findByText("This profile is suspended.")).toBeTruthy();
    expect(screen.queryByText("Hidden while suspended.")).toBeNull();
    expect(listListings).not.toHaveBeenCalled();
    expect(listProfileReviews).not.toHaveBeenCalled();
  });

  it("gives NotFound for an unknown handle", async () => {
    const { api } = profileApi({
      getProfile: vi.fn(async () => {
        throw new ApiError(404, undefined, "not found");
      }),
    });
    renderProfile(api);
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
  });

  it("shows a retryable error when the profile fails to load", async () => {
    const getProfile = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, undefined, "boom"))
      .mockResolvedValue(profile({ handle: "kim_1", displayName: "Kim Lee" }));
    const { api } = profileApi({ getProfile });
    const { user } = renderProfile(api);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Kim Lee" })).toBeTruthy();
  });

  it("keeps the profile when the systems list fails", async () => {
    const { api } = profileApi({
      listListings: vi.fn(async () => {
        throw new ApiError(500, undefined, "boom");
      }),
    });
    renderProfile(api);
    await screen.findByRole("heading", { level: 1, name: "Kim Lee" });
    expect(await screen.findByText("Something went wrong on our side. Try again.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Try again" }).length).toBeGreaterThan(0);
  });

  it("reports the profile once signed in", async () => {
    const report = vi.fn(async () => ({ id: IDS.report }));
    const { api } = profileApi({ report });
    const { user } = renderProfile(api, signedIn());
    await screen.findByRole("heading", { level: 1, name: "Kim Lee" });
    const reports = screen.getAllByRole("button", { name: "Report" });
    await user.click(reports[0]!);
    await user.selectOptions(screen.getByLabelText("Reason"), "spam");
    await user.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(report).toHaveBeenCalledWith({ targetType: "profile", targetID: IDS.profile, reason: "spam" }));
  });

  it("shows no email, only the fields the API returns", async () => {
    const { api } = profileApi();
    const { container } = renderProfile(api);
    await screen.findByRole("heading", { level: 1, name: "Kim Lee" });
    expect(container.textContent).not.toMatch(/@[a-z0-9.-]+\.[a-z]{2,}/i);
  });

  it("uses initials, not an image, when the avatar is not https", async () => {
    const { api } = profileApi({
      getProfile: vi.fn(async () => profile({ handle: "kim_1", displayName: "Kim Lee", avatarURL: "http://example.com/a.png" })),
    });
    const { container } = renderProfile(api);
    await screen.findByRole("heading", { level: 1, name: "Kim Lee" });
    expect(container.querySelector("img")).toBeNull();
  });
});
