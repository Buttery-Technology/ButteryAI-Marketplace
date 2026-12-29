import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { fakeApi } from "@/test/fakeApi";
import { comment, listingDetail, page, review } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { ActivityRows } from "./ListingActivity";

const reload = vi.fn();
const ready = (data = listingDetail()) => ({ status: "ready" as const, data, reload });

const render = (ui: React.ReactElement, session = signedOut) => renderWithApp(<dl>{ui}</dl>, { api: fakeApi(), session });

describe("ActivityRows", () => {
  it("lists reviews with author, rating and text", () => {
    render(<ActivityRows detail={ready()} />);
    const row = screen.getByText("Reviews", { selector: "dt" }).nextElementSibling as HTMLElement;
    expect(within(row).getByRole("link", { name: "Kim" }).getAttribute("href")).toBe("/@kim_1");
    expect(within(row).getByText("Rated 4 of 5")).toBeTruthy();
    expect(within(row).getByText("Vendor contracts")).toBeTruthy();
    expect(within(row).getByText("Caught two auto-renewal clauses.")).toBeTruthy();
  });

  it("omits the rating when the reviewer gave none", () => {
    render(<ActivityRows detail={ready(listingDetail({ reviews: page([review({ rating: undefined })]) }))} />);
    expect(screen.queryByText(/^Rated/)).toBeNull();
  });

  it("nests replies under their comment", () => {
    const reply = comment({ id: "5F708CED-6DE5-45B6-8C7D-445AB7C80E6B", body: "Yes, it does.", parentID: "x" });
    render(<ActivityRows detail={ready(listingDetail({ comments: page([comment({ replies: [reply] })]) }))} />);
    const row = screen.getByText("Discussion", { selector: "dt" }).nextElementSibling as HTMLElement;
    expect(within(row).getByText("Does it handle NDAs?")).toBeTruthy();
    const nested = within(row).getByText("Yes, it does.").closest("ul");
    expect(nested?.parentElement?.closest("li")?.textContent).toContain("Does it handle NDAs?");
  });

  it("shows empty states", () => {
    render(<ActivityRows detail={ready(listingDetail({ reviews: page([]), comments: page([]) }))} />);
    expect(screen.getByText("No reviews yet.")).toBeTruthy();
    expect(screen.getByText("No comments yet.")).toBeTruthy();
  });

  it("shows a loading line", () => {
    render(<ActivityRows detail={{ status: "loading", reload }} />);
    expect(screen.getAllByText("Loading.").length).toBe(2);
  });

  it("shows the mapped error with Try again", async () => {
    const again = vi.fn();
    const r = render(
      <ActivityRows detail={{ status: "error", error: new ApiError(429, undefined, "slow"), reload: again }} />,
    );
    expect(screen.getAllByText("Too many requests. Try again in a minute.").length).toBe(2);
    await r.user.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it("offers Report on each review and comment when signed in", () => {
    renderWithApp(
      <dl>
        <ActivityRows detail={ready()} />
      </dl>,
      { api: fakeApi(), session: signedIn() },
    );
    expect(screen.getAllByRole("button", { name: "Report" }).length).toBe(2);
  });
});
