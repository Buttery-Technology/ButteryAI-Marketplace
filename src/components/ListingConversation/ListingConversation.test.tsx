import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { fakeApi } from "@/test/fakeApi";
import { comment, listingDetail, page, profile } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { ListingConversation } from "./ListingConversation";

const reload = vi.fn();
const ready = (data = listingDetail()) => ({ status: "ready" as const, data, reload });

const show = (ui: React.ReactElement, session = signedOut) => renderWithApp(<dl>{ui}</dl>, { api: fakeApi(), session });
const row = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;

describe("ListingConversation", () => {
  it("lists reviews with author, rating and text", () => {
    show(<ListingConversation detail={ready()} />);
    const reviews = row("Reviews");
    expect(within(reviews).getByRole("link", { name: "Kim" }).getAttribute("href")).toBe("/@kim_1");
    expect(within(reviews).getByText("Rated 4 out of 5")).toBeTruthy();
    expect(within(reviews).getByText("Vendor contracts")).toBeTruthy();
    expect(within(reviews).getByText("Caught two auto-renewal clauses.")).toBeTruthy();
  });

  it("nests replies under their comment", () => {
    const reply = comment({ id: "5F708CED-6DE5-45B6-8C7D-445AB7C80E6B", body: "Yes, it does.", parentID: "x" });
    show(<ListingConversation detail={ready(listingDetail({ comments: page([comment({ replies: [reply] })]) }))} />);
    const discussion = row("Discussion");
    expect(within(discussion).getByText("Does it handle NDAs?")).toBeTruthy();
    const nested = within(discussion).getByText("Yes, it does.").closest("ul");
    expect(nested?.parentElement?.closest("li")?.textContent).toContain("Does it handle NDAs?");
  });

  it("shows empty states", () => {
    show(<ListingConversation detail={ready(listingDetail({ reviews: page([]), comments: page([]) }))} />);
    expect(screen.getByText("No reviews yet.")).toBeTruthy();
    expect(screen.getByText("No comments yet.")).toBeTruthy();
  });

  it("offers Report on each review and comment to someone signed in", () => {
    show(<ListingConversation detail={ready()} />, signedIn({ profile: profile({ handle: "lee_2" }) }));
    expect(screen.getAllByRole("button", { name: "Report" })).toHaveLength(2);
  });

  it("is writable: a signed-in reviewer with a profile gets both composers", () => {
    show(<ListingConversation detail={ready()} />, signedIn({ profile: profile({ handle: "lee_2" }) }));
    expect(screen.getByLabelText("How did it go")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Post review" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Post comment" })).toBeTruthy();
  });

  it("shows a loading line in both rows", () => {
    show(<ListingConversation detail={{ status: "loading", reload }} />);
    expect(screen.getAllByText("Loading.")).toHaveLength(2);
  });

  it("shows the mapped error with Try again", async () => {
    const again = vi.fn();
    const r = show(<ListingConversation detail={{ status: "error", error: new ApiError(429, undefined, "slow"), reload: again }} />);
    expect(screen.getAllByText("Too many requests. Try again in a minute.")).toHaveLength(2);
    await r.user.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it("keeps the conversation when a later reload fails", () => {
    show(<ListingConversation detail={{ status: "error", data: listingDetail(), error: new ApiError(500, undefined, "x"), reload }} />);
    expect(screen.getByText("Caught two auto-renewal clauses.")).toBeTruthy();
    expect(screen.queryByText("Loading.")).toBeNull();
  });
});
