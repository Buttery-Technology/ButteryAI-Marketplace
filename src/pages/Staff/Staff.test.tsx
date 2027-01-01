import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { ListingSummary, Page, Report, StaffAction } from "@/api/types";
import { Header } from "@/components/Header/Header";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingSummary, page, profile, report, review, T0 } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut, type SessionOverrides } from "@/test/render";
import { Staff } from "./Staff";

const staff = signedIn({ isStaff: true });

function staffApi(over: Partial<Api> = {}) {
  const spies = {
    staffListings: vi.fn(async (): Promise<Page<ListingSummary>> => page([listingSummary({ status: "inReview" })])),
    staffReports: vi.fn(async (): Promise<Page<Report>> => page([report()])),
    staffActions: vi.fn(async (): Promise<Page<StaffAction>> => page([])),
    actOnListing: vi.fn(async () => listingSummary()),
    actOnReview: vi.fn(async () => {
      throw new Error("unused");
    }),
    actOnComment: vi.fn(async () => {
      throw new Error("unused");
    }),
    actOnProfile: vi.fn(async () => {
      throw new Error("unused");
    }),
    actOnReport: vi.fn(async () => report({ status: "resolved" })),
  };
  return { spies, api: fakeApi({ ...spies, ...over }) };
}

function renderStaff(session: SessionOverrides = staff, over: Partial<Api> = {}) {
  const { spies, api } = staffApi(over);
  const r = renderWithApp(<Staff />, { api, session, route: "/staff" });
  return { ...r, spies };
}

const row = (name: string) => screen.findByRole("article", { name });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Staff page", () => {
  it.each([
    ["signed out", signedOut],
    ["signed in without staff", signedIn()],
  ])("%s sees the generic NotFound and calls no staff method", async (_label, session) => {
    const { spies } = renderStaff(session);
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
    expect(screen.queryByText(/staff/i)).toBeNull();
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
  });

  it("shows nothing while the session loads", () => {
    const { spies, container } = renderStaff({ status: "loading" });
    expect(container.textContent).toBe("");
    expect(spies.staffListings).not.toHaveBeenCalled();
  });

  it("staff sees the in-review queue as served", async () => {
    const { spies } = renderStaff(staff, {
      staffListings: vi.fn(async () =>
        page([
          listingSummary({ status: "inReview" }),
          listingSummary({ id: IDS.listing2, slug: "support-desk", title: "Support Desk", status: "inReview" }),
        ]),
      ),
    });
    expect(screen.getByRole("heading", { level: 1, name: "Staff" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "In review" }).getAttribute("aria-selected")).toBe("true");
    const first = await row("Contract Reviewer");
    expect(within(first).getByRole("link", { name: "Contract Reviewer" }).getAttribute("href")).toBe(
      "/systems/contract-reviewer",
    );
    expect(within(first).getByRole("link", { name: "@buttery_team" }).getAttribute("href")).toBe("/@buttery_team");
    expect(within(first).getAllByRole("button").map((b) => b.textContent)).toEqual(["Approve", "Hide", "Remove"]);
    const titles = screen.getAllByRole("article").map((a) => within(a).getByRole("heading").textContent);
    expect(titles).toEqual(["Contract Reviewer", "Support Desk"]);
    expect(spies.staffReports).not.toHaveBeenCalled();
    expect(spies.staffActions).not.toHaveBeenCalled();
  });

  it("calls the in-review queue with its status", async () => {
    const staffListings = vi.fn(async () => page([listingSummary({ status: "inReview" })]));
    renderStaff(staff, { staffListings });
    await row("Contract Reviewer");
    expect(staffListings).toHaveBeenCalledWith({ status: "inReview" });
  });

  it("Approve with a note posts the action, reloads the queue and refreshes the header count", async () => {
    const staffListings = vi.fn(async (q?: { status?: string; limit?: number }) =>
      q?.limit === 1 ? page([], { total: 1 }) : page([listingSummary({ status: "inReview" })]),
    );
    const actOnListing = vi.fn(async () => listingSummary());
    const { api } = staffApi({ staffListings, actOnListing });
    const { user } = renderWithApp(
      <>
        <Header />
        <Staff />
      </>,
      { api, session: staff, route: "/staff" },
    );
    const item = await row("Contract Reviewer");
    await user.type(within(item).getByLabelText("Note"), "Looks good.");
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    expect(actOnListing).toHaveBeenCalledWith(IDS.listing, { action: "approve", note: "Looks good." });
    const queueCalls = () => staffListings.mock.calls.filter(([q]) => q?.status === "inReview" && q.limit === undefined);
    const headerCalls = () => staffListings.mock.calls.filter(([q]) => q?.limit === 1);
    await waitFor(() => expect(queueCalls()).toHaveLength(2));
    await waitFor(() => expect(headerCalls()).toHaveLength(2));
  });

  it("an action without a note sends no note", async () => {
    const { user, spies } = renderStaff();
    const item = await row("Contract Reviewer");
    await user.type(within(item).getByLabelText("Note"), "   ");
    await user.click(within(item).getByRole("button", { name: "Hide" }));
    expect(spies.actOnListing).toHaveBeenCalledWith(IDS.listing, { action: "hide" });
  });

  it("the note is capped at 500 characters", async () => {
    renderStaff();
    const item = await row("Contract Reviewer");
    expect(within(item).getByLabelText("Note").getAttribute("maxlength")).toBe("500");
  });

  it("a double-click sends one action", async () => {
    let finish: (v: ListingSummary) => void = () => {};
    const actOnListing = vi.fn(() => new Promise<ListingSummary>((resolve) => (finish = resolve)));
    const { user } = renderStaff(staff, { actOnListing });
    const item = await row("Contract Reviewer");
    const approve = within(item).getByRole("button", { name: "Approve" });
    await user.dblClick(approve);
    expect(actOnListing).toHaveBeenCalledTimes(1);
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    finish(listingSummary());
    await waitFor(() => expect((approve as HTMLButtonElement).disabled).toBe(false));
  });

  it("keeps the row's buttons disabled while the queue reload is pending, so a second click sends nothing", async () => {
    let release: (p: Page<ListingSummary>) => void = () => {};
    const staffListings = vi
      .fn<() => Promise<Page<ListingSummary>>>()
      .mockResolvedValueOnce(page([listingSummary({ status: "inReview" })]))
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const { user, spies } = renderStaff(staff, { staffListings });
    const item = await row("Contract Reviewer");
    await user.type(within(item).getByLabelText("Note"), "Looks good.");
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(staffListings).toHaveBeenCalledTimes(2));
    const buttons = within(item).getAllByRole("button") as HTMLButtonElement[];
    expect(buttons.map((b) => b.disabled)).toEqual([true, true, true]);
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    await user.click(within(item).getByRole("button", { name: "Hide" }));
    expect(spies.actOnListing).toHaveBeenCalledTimes(1);
    release(page([]));
    await waitFor(() => expect(screen.queryByRole("article", { name: "Contract Reviewer" })).toBeNull());
    expect(spies.actOnListing).toHaveBeenCalledTimes(1);
  });

  it("re-enables the row once the reload settles and the row is still listed", async () => {
    let release: (p: Page<ListingSummary>) => void = () => {};
    const same = page([listingSummary({ status: "inReview" })]);
    const staffListings = vi
      .fn<() => Promise<Page<ListingSummary>>>()
      .mockResolvedValueOnce(same)
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const { user } = renderStaff(staff, { staffListings });
    const item = await row("Contract Reviewer");
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(staffListings).toHaveBeenCalledTimes(2));
    const approve = within(item).getByRole("button", { name: "Approve" }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    release(same);
    await waitFor(() => expect(approve.disabled).toBe(false));
  });

  it("Remove asks first and sends nothing when cancelled", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { user, spies } = renderStaff();
    const item = await row("Contract Reviewer");
    await user.click(within(item).getByRole("button", { name: "Remove" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(spies.actOnListing).not.toHaveBeenCalled();
    await user.click(within(item).getByRole("button", { name: "Remove" }));
    expect(spies.actOnListing).toHaveBeenCalledWith(IDS.listing, { action: "remove" });
  });

  it("Approve and Hide don't ask", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const { user, spies } = renderStaff();
    const item = await row("Contract Reviewer");
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(spies.actOnListing).toHaveBeenCalledTimes(1));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("Hidden and removed lists both statuses with their actions", async () => {
    const staffListings = vi.fn(async (q?: { status?: string }) =>
      q?.status === "hidden"
        ? page([listingSummary({ status: "hidden" })])
        : q?.status === "removed"
          ? page([listingSummary({ id: IDS.listing2, slug: "support-desk", title: "Support Desk", status: "removed" })])
          : page([]),
    );
    const { user } = renderStaff(staff, { staffListings });
    await user.click(screen.getByRole("tab", { name: "Hidden and removed" }));
    const hidden = await row("Contract Reviewer");
    const removed = await row("Support Desk");
    expect(staffListings).toHaveBeenCalledWith({ status: "hidden" });
    expect(staffListings).toHaveBeenCalledWith({ status: "removed" });
    expect(within(hidden).getAllByRole("button").map((b) => b.textContent)).toEqual(["Restore", "Remove"]);
    expect(within(removed).getAllByRole("button").map((b) => b.textContent)).toEqual(["Restore"]);
    expect(screen.getByRole("heading", { name: "Hidden" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Removed" })).toBeTruthy();
  });

  it("an empty queue says so", async () => {
    renderStaff(staff, { staffListings: vi.fn(async () => page([])) });
    expect(await screen.findByText("Nothing is waiting for review.")).toBeTruthy();
  });

  it("a long queue says how many are showing", async () => {
    renderStaff(staff, {
      staffListings: vi.fn(async () => page([listingSummary({ status: "inReview" })], { total: 60, hasMore: true })),
    });
    expect(await screen.findByText("Showing 1 of 60.")).toBeTruthy();
  });

  describe("Reports", () => {
    async function openReports(over: Partial<Api>) {
      const r = renderStaff(staff, over);
      await r.user.click(screen.getByRole("tab", { name: "Reports" }));
      return r;
    }

    it("shows the open reports with the target, reason, note and link; Resolve posts the report action", async () => {
      const { user, spies } = await openReports({});
      const item = await row("Report on listing Contract Reviewer");
      expect(spies.staffReports).toHaveBeenCalledWith({ status: "open" });
      expect(within(item).getByText("Listing")).toBeTruthy();
      expect(within(item).getByText("Spam")).toBeTruthy();
      expect(within(item).getByText("Looks like spam.")).toBeTruthy();
      expect(within(item).getByRole("link", { name: "Contract Reviewer" }).getAttribute("href")).toBe(
        `/systems/${IDS.listing}`,
      );
      expect(within(item).getAllByRole("button").map((b) => b.textContent)).toEqual([
        "Hide",
        "Remove",
        "Resolve",
        "Dismiss",
      ]);
      await user.click(within(item).getByRole("button", { name: "Resolve" }));
      expect(spies.actOnReport).toHaveBeenCalledWith(IDS.report, { action: "resolve" });
      await waitFor(() => expect(spies.staffReports).toHaveBeenCalledTimes(2));
    });

    it("Dismiss sends the note", async () => {
      const { user, spies } = await openReports({});
      const item = await row("Report on listing Contract Reviewer");
      await user.type(within(item).getByLabelText("Note"), "Not spam.");
      await user.click(within(item).getByRole("button", { name: "Dismiss" }));
      expect(spies.actOnReport).toHaveBeenCalledWith(IDS.report, { action: "dismiss", note: "Not spam." });
    });

    it("hides a reported listing through the listing action", async () => {
      const { user, spies } = await openReports({});
      const item = await row("Report on listing Contract Reviewer");
      await user.click(within(item).getByRole("button", { name: "Hide" }));
      expect(spies.actOnListing).toHaveBeenCalledWith(IDS.listing, { action: "hide" });
      expect(await within(item).findByText("Listing hidden.")).toBeTruthy();
      expect(spies.actOnReport).not.toHaveBeenCalled();
    });

    it("acts on a reported review and comment through their own endpoints", async () => {
      const actOnReview = vi.fn(async () => {
        throw new Error("unused");
      });
      const actOnComment = vi.fn(async () => {
        throw new Error("unused");
      });
      const staffReports = vi.fn(async () =>
        page([
          report({ id: "R1", targetType: "review", targetID: IDS.review, targetSummary: "Worked well." }),
          report({ id: "R2", targetType: "comment", targetID: IDS.comment, targetSummary: "Buy now." }),
        ]),
      );
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
      const { user } = await openReports({ staffReports, actOnReview, actOnComment });
      const reviewRow = await row("Report on review Worked well.");
      expect(within(reviewRow).queryByRole("link")).toBeNull();
      await user.click(within(reviewRow).getByRole("button", { name: "Hide" }));
      expect(actOnReview).toHaveBeenCalledWith(IDS.review, { action: "hide" });
      const commentRow = await row("Report on comment Buy now.");
      await user.click(within(commentRow).getByRole("button", { name: "Remove" }));
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(actOnComment).toHaveBeenCalledWith(IDS.comment, { action: "remove" });
    });

    it("suspends a reported profile by its handle after confirming", async () => {
      const actOnProfile = vi.fn(async () => {
        throw new ApiError(409, undefined, "conflict");
      });
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
      const { user } = await openReports({
        staffReports: vi.fn(async () =>
          page([report({ targetType: "profile", targetID: IDS.profile, targetSummary: "kim_1" })]),
        ),
        actOnProfile,
      });
      const item = await row("Report on profile kim_1");
      expect(within(item).getByRole("link", { name: "@kim_1" }).getAttribute("href")).toBe("/@kim_1");
      await user.click(within(item).getByRole("button", { name: "Suspend" }));
      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/^Suspend @kim_1\?/));
      expect(actOnProfile).toHaveBeenCalledWith("kim_1", { action: "suspend" });
      expect(await within(item).findByRole("alert")).toBeTruthy();
      expect(within(item).getByRole("alert").textContent).toBe("That conflicts with a recent change. Reload and try again.");
    });

    it("after hiding a reported review the row offers Restore, and Restore goes out", async () => {
      const actOnReview = vi
        .fn()
        .mockResolvedValueOnce(review({ status: "hidden" }))
        .mockResolvedValueOnce(review({ status: "public" }));
      const { user } = await openReports({
        staffReports: vi.fn(async () =>
          page([report({ targetType: "review", targetID: IDS.review, targetSummary: "Worked well." })]),
        ),
        actOnReview,
      });
      const item = await row("Report on review Worked well.");
      const names = () => within(item).getAllByRole("button").map((b) => b.textContent);
      expect(names()).toEqual(["Hide", "Remove", "Restore", "Resolve", "Dismiss"]);
      await user.click(within(item).getByRole("button", { name: "Hide" }));
      expect(actOnReview).toHaveBeenCalledWith(IDS.review, { action: "hide" });
      await waitFor(() => expect(names()).toEqual(["Restore", "Remove", "Resolve", "Dismiss"]));
      await user.click(within(item).getByRole("button", { name: "Restore" }));
      expect(actOnReview).toHaveBeenLastCalledWith(IDS.review, { action: "restore" });
      await waitFor(() => expect(names()).toEqual(["Hide", "Remove", "Resolve", "Dismiss"]));
    });

    it("after suspending a reported profile the row offers Unsuspend, and Unsuspend goes out", async () => {
      vi.spyOn(window, "confirm").mockReturnValue(true);
      const actOnProfile = vi
        .fn()
        .mockResolvedValueOnce(profile({ handle: "kim_1", status: "suspended" }))
        .mockResolvedValueOnce(profile({ handle: "kim_1", status: "active" }));
      const { user } = await openReports({
        staffReports: vi.fn(async () =>
          page([report({ targetType: "profile", targetID: IDS.profile, targetSummary: "kim_1" })]),
        ),
        actOnProfile,
      });
      const item = await row("Report on profile kim_1");
      const names = () => within(item).getAllByRole("button").map((b) => b.textContent);
      expect(names()).toEqual(["Suspend", "Unsuspend", "Resolve", "Dismiss"]);
      await user.click(within(item).getByRole("button", { name: "Suspend" }));
      expect(actOnProfile).toHaveBeenCalledWith("kim_1", { action: "suspend" });
      await waitFor(() => expect(names()).toEqual(["Unsuspend", "Resolve", "Dismiss"]));
      await user.click(within(item).getByRole("button", { name: "Unsuspend" }));
      expect(actOnProfile).toHaveBeenLastCalledWith("kim_1", { action: "unsuspend" });
      await waitFor(() => expect(names()).toEqual(["Suspend", "Resolve", "Dismiss"]));
    });

    it("a transition the server rejects shows its error in the row", async () => {
      const { user } = await openReports({
        staffReports: vi.fn(async () =>
          page([report({ targetType: "review", targetID: IDS.review, targetSummary: "Worked well." })]),
        ),
        actOnReview: vi.fn(async () => {
          throw new ApiError(409, undefined, "conflict");
        }),
      });
      const item = await row("Report on review Worked well.");
      await user.click(within(item).getByRole("button", { name: "Restore" }));
      expect((await within(item).findByRole("alert")).textContent).toBe(
        "That conflicts with a recent change. Reload and try again.",
      );
      expect(within(item).getAllByRole("button").map((b) => b.textContent)).toEqual([
        "Hide",
        "Remove",
        "Restore",
        "Resolve",
        "Dismiss",
      ]);
    });

    it("a profile report without a readable handle shows the id and no profile action", async () => {
      const { spies } = await openReports({
        staffReports: vi.fn(async () => page([report({ targetType: "profile", targetID: IDS.profile, targetSummary: "" })])),
      });
      const item = await row("Report on profile");
      expect(within(item).getByText(IDS.profile)).toBeTruthy();
      expect(within(item).queryByRole("button", { name: "Suspend" })).toBeNull();
      expect(within(item).getAllByRole("button").map((b) => b.textContent)).toEqual(["Resolve", "Dismiss"]);
      expect(spies.actOnProfile).not.toHaveBeenCalled();
    });

    it("never renders an email", async () => {
      const { container } = await openReports({});
      await row("Report on listing Contract Reviewer");
      expect(container.textContent).not.toMatch(/[^\s@]+@[^\s@]+\.[a-z]{2,}/i);
    });

    it("no open reports says so", async () => {
      await openReports({ staffReports: vi.fn(async () => page([])) });
      expect(await screen.findByText("No open reports.")).toBeTruthy();
    });
  });

  it("Actions log lists staff actions", async () => {
    const staffActions = vi.fn(async () =>
      page<StaffAction>([
        {
          id: "A1",
          actorUserID: IDS.user,
          action: "hide",
          targetType: "listing",
          targetID: IDS.listing,
          note: "Spam links.",
          createdAt: T0,
        },
      ]),
    );
    const { user } = renderStaff(staff, { staffActions });
    await user.click(screen.getByRole("tab", { name: "Actions log" }));
    const item = await screen.findByRole("listitem");
    expect(staffActions).toHaveBeenCalledWith();
    expect(within(item).getByText("hide")).toBeTruthy();
    expect(within(item).getByText("Spam links.")).toBeTruthy();
    expect(within(item).getByRole("link", { name: IDS.listing }).getAttribute("href")).toBe(`/systems/${IDS.listing}`);
  });

  it("a 403 from a staff list shows the mapped message without crashing", async () => {
    renderStaff(staff, {
      staffListings: vi.fn(async () => {
        throw new ApiError(403, "FORBIDDEN", "Forbidden");
      }),
    });
    expect(await screen.findByText("You don't have access to that.")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Reports" })).toBeTruthy();
  });

  it("a 403 from an action shows the mapped message in the row and keeps the note", async () => {
    const { user } = renderStaff(staff, {
      actOnListing: vi.fn(async () => {
        throw new ApiError(403, undefined, "Forbidden");
      }),
    });
    const item = await row("Contract Reviewer");
    await user.type(within(item).getByLabelText("Note"), "ok");
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    expect((await within(item).findByRole("alert")).textContent).toBe("You don't have access to that.");
    expect((within(item).getByLabelText("Note") as HTMLTextAreaElement).value).toBe("ok");
  });

  it("arrow keys move between tabs", async () => {
    const { user } = renderStaff();
    await row("Contract Reviewer");
    screen.getByRole("tab", { name: "In review" }).focus();
    await user.keyboard("{ArrowRight}");
    const hidden = screen.getByRole("tab", { name: "Hidden and removed" });
    expect(document.activeElement).toBe(hidden);
    expect(hidden.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Actions log" }).getAttribute("aria-selected")).toBe("true");
  });
});
