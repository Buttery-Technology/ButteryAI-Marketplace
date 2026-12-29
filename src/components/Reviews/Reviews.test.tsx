import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Page, Review, ReviewRequest, Viewer } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS, page, profile, review } from "@/test/fixtures";
import { renderWithApp, signedIn, type SessionOverrides } from "@/test/render";
import { Reviews } from "./Reviews";

const viewer = (over: Partial<Viewer> = {}): Viewer => ({ isPublisher: false, isStaff: false, favorited: false, ...over });
const writer = signedIn({ profile: profile({ id: IDS.user, handle: "lee_2", displayName: "Lee" }) });
const MY_REVIEW = "9A8B7C6D-5E4F-4A3B-8C2D-1E0F9A8B7C6D";

type Opts = { initial?: Page<Review>; viewer?: Viewer; session?: SessionOverrides; api?: Parameters<typeof fakeApi>[0] };
const show = ({ initial = page([review()]), viewer: v = viewer(), session = writer, api = {} }: Opts = {}) =>
  renderWithApp(<Reviews listingID={IDS.listing} initial={initial} viewer={v} />, { api: fakeApi(api), session });

const posted = (body: ReviewRequest): Review =>
  review({ id: MY_REVIEW, author: { handle: "lee_2", displayName: "Lee" }, ...body, rating: body.rating });

describe("Reviews", () => {
  it("renders reviews with the author link and sanitized text", () => {
    show({ initial: page([review({ howItWent: "Good <script>x()</script>**call**" })]) });
    const item = screen.getByRole("article");
    expect(within(item).getByRole("link", { name: "Kim" }).getAttribute("href")).toBe("/@kim_1");
    expect(within(item).getByText("Rated 4 out of 5")).toBeTruthy();
    expect(within(item).getByText("Vendor contracts")).toBeTruthy();
    expect(item.querySelector("strong")?.textContent).toBe("call");
    expect(item.querySelector("script")).toBeNull();
  });

  it("omits the rating line when the reviewer gave none", () => {
    show({ initial: page([review({ rating: undefined })]) });
    expect(screen.queryByText(/^Rated/)).toBeNull();
  });

  it("posts { rating: 4, whereUsed, howItWent }", async () => {
    const postReview = vi.fn(async (_id: string, body: ReviewRequest) => posted(body));
    const r = show({ api: { postReview } });
    await r.user.selectOptions(screen.getByLabelText("Rating (optional)"), "4");
    await r.user.type(screen.getByLabelText("Where did you use it"), "Lease renewals");
    await r.user.type(screen.getByLabelText("How did it go"), "Found the notice period.");
    await r.user.click(screen.getByRole("button", { name: "Post review" }));
    expect(postReview).toHaveBeenCalledWith(IDS.listing, { rating: 4, whereUsed: "Lease renewals", howItWent: "Found the notice period." });
    expect(await screen.findByText("Lease renewals")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Post review" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  });

  it("omits rating when unset", async () => {
    const postReview = vi.fn(async (_id: string, body: ReviewRequest) => posted(body));
    const r = show({ api: { postReview } });
    await r.user.type(screen.getByLabelText("How did it go"), "Fine.");
    await r.user.click(screen.getByRole("button", { name: "Post review" }));
    expect(postReview.mock.calls[0][1]).toStrictEqual({ whereUsed: "", howItWent: "Fine." });
  });

  it("a rating alone is enough to post", async () => {
    const r = show();
    const submit = screen.getByRole("button", { name: "Post review" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await r.user.selectOptions(screen.getByLabelText("Rating (optional)"), "5");
    expect(submit.disabled).toBe(false);
  });

  it("over-limit text disables submit", async () => {
    const r = show();
    await r.user.type(screen.getByLabelText("How did it go"), "ok");
    await r.user.click(screen.getByLabelText("Where did you use it"));
    await r.user.paste("x".repeat(301));
    expect((screen.getByRole("button", { name: "Post review" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("ALREADY_REVIEWED renders its mapped message", async () => {
    const postReview = vi.fn(async (): Promise<Review> => {
      throw new ApiError(409, "ALREADY_REVIEWED", "x");
    });
    const r = show({ api: { postReview } });
    await r.user.type(screen.getByLabelText("How did it go"), "Again.");
    await r.user.click(screen.getByRole("button", { name: "Post review" }));
    expect(await screen.findByText("You've already reviewed this.")).toBeTruthy();
  });

  it("PROFILE_REQUIRED links to /me", async () => {
    const postReview = vi.fn(async (): Promise<Review> => {
      throw new ApiError(403, "PROFILE_REQUIRED", "x");
    });
    const r = show({ api: { postReview } });
    await r.user.type(screen.getByLabelText("How did it go"), "Hi.");
    await r.user.click(screen.getByRole("button", { name: "Post review" }));
    expect(await screen.findByText("Create your marketplace profile first.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Set up your profile" }).getAttribute("href")).toBe("/me");
  });

  it("the publisher sees no composer", () => {
    show({ viewer: viewer({ isPublisher: true }) });
    expect(screen.queryByRole("button", { name: "Post review" })).toBeNull();
    expect(screen.queryByLabelText("How did it go")).toBeNull();
  });

  it("signed out sees a sign-in link instead of the composer", () => {
    show({ session: { status: "signedOut" }, viewer: undefined });
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByLabelText("How did it go")).toBeNull();
  });

  it("signed in without a profile is sent to /me", () => {
    show({ session: signedIn() });
    expect(screen.getByRole("link", { name: "Set up your profile" }).getAttribute("href")).toBe("/me");
    expect(screen.queryByLabelText("How did it go")).toBeNull();
  });

  it("own review: Edit puts the new text", async () => {
    const mine = review({ id: MY_REVIEW, author: { handle: "lee_2", displayName: "Lee" }, rating: 3, whereUsed: "NDAs", howItWent: "Okay." });
    const putReview = vi.fn(async (_id: string, body: ReviewRequest) => ({ ...mine, ...body, editedAt: "2026-12-23T00:00:00Z" }));
    const r = show({ initial: page([review(), mine]), viewer: viewer({ myReviewID: MY_REVIEW.toLowerCase() }), api: { putReview } });
    expect(screen.queryByRole("button", { name: "Post review" })).toBeNull();
    await r.user.click(screen.getByRole("button", { name: "Edit" }));
    const how = screen.getByLabelText("How did it go") as HTMLTextAreaElement;
    expect(how.value).toBe("Okay.");
    await r.user.clear(how);
    await r.user.type(how, "Better after v2.");
    await r.user.click(screen.getByRole("button", { name: "Save review" }));
    expect(putReview).toHaveBeenCalledWith(MY_REVIEW, { rating: 3, whereUsed: "NDAs", howItWent: "Better after v2." });
    expect(await screen.findByText("Better after v2.")).toBeTruthy();
    expect(screen.getByText("Edited")).toBeTruthy();
  });

  it("own review: Delete asks first, then removes it and brings the composer back", async () => {
    const mine = review({ id: MY_REVIEW, author: { handle: "lee_2", displayName: "Lee" }, howItWent: "Mine." });
    const deleteReview = vi.fn(async (_id: string) => {});
    const r = show({ initial: page([mine]), viewer: viewer({ myReviewID: MY_REVIEW }), api: { deleteReview } });
    await r.user.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteReview).not.toHaveBeenCalled();
    await r.user.click(screen.getByRole("button", { name: "Delete review" }));
    expect(deleteReview).toHaveBeenCalledWith(MY_REVIEW);
    await waitFor(() => expect(screen.queryByText("Mine.")).toBeNull());
    expect(screen.getByRole("button", { name: "Post review" })).toBeTruthy();
  });

  it("others' reviews have Report, your own does not", () => {
    const mine = review({ id: MY_REVIEW, author: { handle: "lee_2", displayName: "Lee" } });
    show({ initial: page([review(), mine]), viewer: viewer({ myReviewID: MY_REVIEW }) });
    const [theirs, own] = screen.getAllByRole("article");
    expect(within(theirs).getByRole("button", { name: "Report" })).toBeTruthy();
    expect(within(own).queryByRole("button", { name: "Report" })).toBeNull();
  });

  it("loads the first page when none was given, then Load more appends without duplicates", async () => {
    const second = review({ id: "5F8C6CFE-6DE5-45B6-CC7D-445AB700E86B", author: { handle: "ana_3", displayName: "Ana" } });
    const listReviews = vi
      .fn()
      .mockResolvedValueOnce(page([review()], { hasMore: true, total: 2 }))
      .mockResolvedValueOnce(page([review(), second], { offset: 1, total: 2 }));
    const r = renderWithApp(<Reviews listingID={IDS.listing} viewer={viewer()} />, { api: fakeApi({ listReviews }), session: writer });
    expect(await screen.findByRole("link", { name: "Kim" })).toBeTruthy();
    expect(listReviews).toHaveBeenNthCalledWith(1, IDS.listing, { limit: 20, offset: 0 });
    await r.user.click(screen.getByRole("button", { name: "Load more reviews" }));
    expect(await screen.findByRole("link", { name: "Ana" })).toBeTruthy();
    expect(listReviews).toHaveBeenNthCalledWith(2, IDS.listing, { limit: 20, offset: 1 });
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Load more reviews" })).toBeNull();
  });

  it("an empty list says so", () => {
    show({ initial: page([]) });
    expect(screen.getByText("No reviews yet.")).toBeTruthy();
  });
});
