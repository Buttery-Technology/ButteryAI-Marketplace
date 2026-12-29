import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { ReportRequest } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { ReportButton } from "./ReportButton";

const created = { id: IDS.report };

async function open(r: ReturnType<typeof renderWithApp>) {
  await r.user.click(screen.getByRole("button", { name: "Report" }));
}

describe("ReportButton", () => {
  it("links to sign-in when signed out", () => {
    renderWithApp(<ReportButton targetType="profile" targetID={IDS.profile} />, { session: signedOut });
    const link = screen.getByRole("link", { name: "Report" });
    expect(link.getAttribute("href")).toContain("/login?next=");
    expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
  });

  it("posts exactly the chosen reason and note", async () => {
    const report = vi.fn(async (_: ReportRequest) => created);
    const r = renderWithApp(<ReportButton targetType="review" targetID={IDS.review} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    await open(r);
    const send = screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await r.user.selectOptions(screen.getByLabelText("Reason"), "spam");
    await r.user.type(screen.getByLabelText("Note (optional)"), "Sells things");
    await r.user.click(send);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith({ targetType: "review", targetID: IDS.review, reason: "spam", note: "Sells things" });
    expect(await screen.findByText("Thanks. We'll take a look.")).toBeTruthy();
    expect(screen.queryByLabelText("Reason")).toBeNull();
  });

  it("omits an empty note", async () => {
    const report = vi.fn(async (_: ReportRequest) => created);
    const r = renderWithApp(<ReportButton targetType="profile" targetID={IDS.profile} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    await open(r);
    await r.user.selectOptions(screen.getByLabelText("Reason"), "abuse");
    await r.user.type(screen.getByLabelText("Note (optional)"), "   ");
    await r.user.click(screen.getByRole("button", { name: "Send report" }));
    expect(report).toHaveBeenCalledWith({ targetType: "profile", targetID: IDS.profile, reason: "abuse" });
  });

  it("shows the mapped error and never retries", async () => {
    const report = vi.fn(async (_: ReportRequest): Promise<{ id: string }> => {
      throw new ApiError(429, "RATE_LIMITED_LOCAL", "Rate limited");
    });
    const r = renderWithApp(<ReportButton targetType="listing" targetID={IDS.listing} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    await open(r);
    await r.user.selectOptions(screen.getByLabelText("Reason"), "malware");
    await r.user.click(screen.getByRole("button", { name: "Send report" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Too many requests. Try again in a minute.");
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("disables the form while the request is in flight", async () => {
    let finish: (v: { id: string }) => void = () => {};
    const report = vi.fn(() => new Promise<{ id: string }>((res) => (finish = res)));
    const r = renderWithApp(<ReportButton targetType="listing" targetID={IDS.listing} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    await open(r);
    await r.user.selectOptions(screen.getByLabelText("Reason"), "other");
    await r.user.click(screen.getByRole("button", { name: "Send report" }));
    expect((screen.getByRole("button", { name: "Sending" }) as HTMLButtonElement).disabled).toBe(true);
    finish(created);
    await screen.findByText("Thanks. We'll take a look.");
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("disables send when the note is over 1000 characters", async () => {
    const r = renderWithApp(<ReportButton targetType="listing" targetID={IDS.listing} />, {
      api: fakeApi(),
      session: signedIn(),
    });
    await open(r);
    await r.user.selectOptions(screen.getByLabelText("Reason"), "other");
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "x".repeat(1001) } });
    expect((screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("1 over")).toBeTruthy();
  });

  it("closes on Cancel without sending", async () => {
    const report = vi.fn();
    const r = renderWithApp(<ReportButton targetType="listing" targetID={IDS.listing} />, {
      api: fakeApi({ report }),
      session: signedIn(),
    });
    await open(r);
    await r.user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByLabelText("Reason")).toBeNull());
    expect(report).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Report" })).toBeTruthy();
  });
});
