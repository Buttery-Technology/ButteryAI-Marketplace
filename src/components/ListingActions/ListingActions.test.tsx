import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingSummary } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { ListingActions } from "./ListingActions";

const listing = listingSummary({ id: IDS.listing, slug: "contract-reviewer", title: "Contract Reviewer" });
const viewer = { isPublisher: false, isStaff: false, favorited: false };

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "share");
});

describe("ListingActions", () => {
  it("links to sign-in for favorite and report when signed out", () => {
    renderWithApp(<ListingActions listing={listing} />, { session: signedOut });
    expect(screen.getByRole("link", { name: "Favorite" }).getAttribute("href")).toContain("/login?next=");
    expect(screen.getByRole("link", { name: "Report" }).getAttribute("href")).toContain("/login?next=");
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("omits Favorite until the viewer state is known", () => {
    renderWithApp(<ListingActions listing={listing} />, { session: signedIn() });
    expect(screen.queryByRole("button", { name: "Favorite" })).toBeNull();
    expect(screen.getByRole("button", { name: "Report" })).toBeTruthy();
  });

  it("favorites optimistically", async () => {
    let finish: () => void = () => {};
    const favorite = vi.fn(() => new Promise<void>((res) => (finish = res)));
    const r = renderWithApp(<ListingActions listing={listing} viewer={viewer} />, {
      api: fakeApi({ favorite }),
      session: signedIn(),
    });
    const button = screen.getByRole("button", { name: "Favorite" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    await r.user.click(button);
    expect(favorite).toHaveBeenCalledWith(IDS.listing);
    expect(screen.getByRole("button", { name: "Favorite" }).getAttribute("aria-pressed")).toBe("true");
    finish();
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Favorite" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("unfavorites when already favorited", async () => {
    const unfavorite = vi.fn(async () => {});
    const r = renderWithApp(<ListingActions listing={listing} viewer={{ ...viewer, favorited: true }} />, {
      api: fakeApi({ unfavorite }),
      session: signedIn(),
    });
    const button = screen.getByRole("button", { name: "Favorite" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await r.user.click(button);
    expect(unfavorite).toHaveBeenCalledWith(IDS.listing);
    expect(screen.getByRole("button", { name: "Favorite" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("rolls back and shows the message when the limit is reached", async () => {
    const favorite = vi.fn(async () => {
      throw new ApiError(409, "LIMIT_REACHED", "limit");
    });
    const r = renderWithApp(<ListingActions listing={listing} viewer={viewer} />, {
      api: fakeApi({ favorite }),
      session: signedIn(),
    });
    await r.user.click(screen.getByRole("button", { name: "Favorite" }));
    expect((await screen.findByRole("alert")).textContent).toBe("You've reached a limit for your account.");
    expect(screen.getByRole("button", { name: "Favorite" }).getAttribute("aria-pressed")).toBe("false");
    expect(favorite).toHaveBeenCalledTimes(1);
  });

  it("shares through navigator.share when available", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const r = renderWithApp(<ListingActions listing={listing} />, { session: signedOut });
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith({
      title: "Contract Reviewer",
      url: "https://marketplace.butteryai.com/systems/contract-reviewer",
    });
  });

  it("copies the link when sharing is unavailable, then reverts", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => {});
    renderWithApp(<ListingActions listing={listing} />, { session: signedOut });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await act(async () => {});
    expect(writeText).toHaveBeenCalledWith("https://marketplace.butteryai.com/systems/contract-reviewer");
    expect(screen.getByRole("button", { name: "Link copied" })).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("shares a model page at its model path", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const model = listingSummary({ kind: "model", slug: undefined, title: "GPT-5", provider: "openai", model: "gpt-5" });
    const r = renderWithApp(<ListingActions listing={model} />, { session: signedOut });
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith({ title: "GPT-5", url: "https://marketplace.butteryai.com/models/openai/gpt-5" });
  });
});
