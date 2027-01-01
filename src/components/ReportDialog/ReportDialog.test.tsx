import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createClient } from "@/api/client";
import { makeApi } from "@/api/marketplace";
import type { ReportRequest } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS } from "@/test/fixtures";
import { renderWithApp, signedIn } from "@/test/render";
import { ReportDialog } from "./ReportDialog";

const open = async (r: ReturnType<typeof renderWithApp>) => {
  await r.user.click(screen.getByRole("button", { name: "Report" }));
  return screen.getByRole("dialog", { name: "Report" });
};

describe("ReportDialog", () => {
  it("posts exactly the target, reason and trimmed note", async () => {
    const report = vi.fn(async (_b: ReportRequest) => ({ id: IDS.report }));
    const r = renderWithApp(<ReportDialog targetType="review" targetID={IDS.review} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    const dialog = await open(r);
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "spam");
    await r.user.type(within(dialog).getByLabelText("Note (optional)"), "  Same link in every review.  ");
    await r.user.click(within(dialog).getByRole("button", { name: "Send report" }));
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][0]).toStrictEqual({
      targetType: "review",
      targetID: IDS.review,
      reason: "spam",
      note: "Same link in every review.",
    });
    expect(await screen.findByText("Thanks. We'll take a look.")).toBeTruthy();
  });

  it("disables sending while the request is in flight, then says thanks", async () => {
    let finish!: (v: { id: string }) => void;
    const report = vi.fn(() => new Promise<{ id: string }>((res) => (finish = res)));
    const r = renderWithApp(<ReportDialog targetType="listing" targetID={IDS.listing} />, { api: fakeApi({ report }), session: signedIn() });
    const dialog = await open(r);
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "other");
    await r.user.click(within(dialog).getByRole("button", { name: "Send report" }));
    expect((within(dialog).getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(true);
    finish({ id: IDS.report });
    expect(await screen.findByText("Thanks. We'll take a look.")).toBeTruthy();
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("omits an empty note", async () => {
    const report = vi.fn(async (_b: ReportRequest) => ({ id: IDS.report }));
    const r = renderWithApp(<ReportDialog targetType="listing" targetID={IDS.listing} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    const dialog = await open(r);
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "misleading");
    await r.user.type(within(dialog).getByLabelText("Note (optional)"), "   ");
    await r.user.click(within(dialog).getByRole("button", { name: "Send report" }));
    expect(report.mock.calls[0][0]).toStrictEqual({ targetType: "listing", targetID: IDS.listing, reason: "misleading" });
  });

  it("offers the seven reasons and needs one before sending", async () => {
    const r = renderWithApp(<ReportDialog targetType="comment" targetID={IDS.comment} />, { session: signedIn() });
    const dialog = await open(r);
    const values = within(dialog)
      .getAllByRole("option")
      .map((o) => (o as HTMLOptionElement).value)
      .filter(Boolean);
    expect(values).toEqual(["spam", "abuse", "illegal", "copyright", "malware", "misleading", "other"]);
    expect((within(dialog).getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a note over 1000 characters disables sending", async () => {
    const r = renderWithApp(<ReportDialog targetType="comment" targetID={IDS.comment} />, { session: signedIn() });
    const dialog = await open(r);
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "other");
    await r.user.click(within(dialog).getByLabelText("Note (optional)"));
    await r.user.paste("x".repeat(1001));
    expect((within(dialog).getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("cancel closes the dialog without a request", async () => {
    const r = renderWithApp(<ReportDialog targetType="comment" targetID={IDS.comment} />, { session: signedIn() });
    const dialog = await open(r);
    await r.user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("signed out offers a sign-in link and no form", async () => {
    const r = renderWithApp(<ReportDialog targetType="listing" targetID={IDS.listing} />);
    const dialog = await open(r);
    expect(within(dialog).getByRole("link", { name: "Sign in" }).getAttribute("href")).toMatch(/^https:\/\/www\.butteryai\.com\/login\?next=/);
    expect(within(dialog).queryByLabelText("Reason")).toBeNull();
  });

  it("shows the rate-limit message and makes no second request while the client is blocked", async () => {
    const fetchFn = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "slow down" } }), {
          status: 429,
          headers: { "Content-Type": "application/json" },
        }),
    );
    const api = makeApi(createClient({ apiRoot: "https://x.test/api", fetchFn: fetchFn as unknown as typeof fetch, now: () => 1_000 }));
    const report = vi.spyOn(api, "report");
    const r = renderWithApp(<ReportDialog targetType="review" targetID={IDS.review} />, { api, session: signedIn() });
    const dialog = await open(r);
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "spam");
    const send = within(dialog).getByRole("button", { name: "Send report" });
    await r.user.click(send);
    expect(await within(dialog).findByText("Too many requests. Try again in a minute.")).toBeTruthy();
    await r.user.click(send);
    expect(await within(dialog).findByText("Too many requests. Try again in a minute.")).toBeTruthy();
    expect(report).toHaveBeenCalledTimes(2);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
