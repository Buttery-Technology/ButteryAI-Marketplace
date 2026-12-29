import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithApp } from "@/test/render";
import { ShareButton } from "./ShareButton";

const URL_ = "https://marketplace.butteryai.com/systems/contract-reviewer";

const setShare = (fn: ((data: ShareData) => Promise<void>) | undefined) =>
  Object.defineProperty(navigator, "share", { value: fn, configurable: true, writable: true });

afterEach(() => {
  setShare(undefined);
  vi.useRealTimers();
});

describe("ShareButton", () => {
  it("prefers navigator.share and does not touch the clipboard", async () => {
    const share = vi.fn(async (_d: ShareData) => {});
    setShare(share);
    const r = renderWithApp(<ShareButton title="Contract Reviewer" url={URL_} />);
    const write = vi.spyOn(navigator.clipboard, "writeText");
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith({ title: "Contract Reviewer", url: URL_ });
    expect(write).not.toHaveBeenCalled();
  });

  it("a cancelled share sheet does nothing", async () => {
    setShare(async () => {
      throw new DOMException("cancel", "AbortError");
    });
    const r = renderWithApp(<ShareButton title="Contract Reviewer" url={URL_} />);
    const write = vi.spyOn(navigator.clipboard, "writeText");
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(write).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("falls back to the clipboard and shows Link copied for 2 s", async () => {
    renderWithApp(<ShareButton title="Contract Reviewer" url={URL_} />);
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share" }));
    });
    expect(write).toHaveBeenCalledWith(URL_);
    expect(screen.getByRole("button", { name: "Link copied" })).toBeTruthy();
    act(() => vi.advanceTimersByTime(1999));
    expect(screen.getByRole("button", { name: "Link copied" })).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("says so when the clipboard refuses", async () => {
    const r = renderWithApp(<ShareButton title="Contract Reviewer" url={URL_} />);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByText("Couldn't copy the link.")).toBeTruthy();
  });

  it("unmounting clears the Link copied timer", async () => {
    const r = renderWithApp(<ShareButton title="Contract Reviewer" url={URL_} />);
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share" }));
    });
    r.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
