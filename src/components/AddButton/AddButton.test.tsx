import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingSummary } from "@/test/fixtures";
import { renderWithApp, signedIn } from "@/test/render";
import { AddButton } from "./AddButton";

afterEach(() => vi.useRealTimers());

const link = `butteryai://marketplace/add?listing=${IDS.listing}&version=1`;

describe("AddButton", () => {
  it("not live: a disabled button with the coming copy that never navigates", async () => {
    const open = vi.fn();
    const before = window.location.href;
    const r = renderWithApp(<AddButton listing={listingSummary()} live={false} open={open} />);
    const button = screen.getByRole("button", { name: "Add to ButteryAI" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText("Coming in ButteryAI 1.2.9")).toBeTruthy();
    await r.user.click(button);
    expect(open).not.toHaveBeenCalled();
    expect(window.location.href).toBe(before);
  });

  it.each([
    ["signed out", undefined],
    ["signed in", signedIn()],
  ])("live, %s: one click opens the deep link once and makes no API call", async (_label, session) => {
    const open = vi.fn();
    const recordAdd = vi.fn();
    const r = renderWithApp(<AddButton listing={listingSummary()} live open={open} />, {
      api: fakeApi({ recordAdd }),
      session,
    });
    await r.user.click(screen.getByRole("button", { name: "Add to ButteryAI" }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(link);
    expect(recordAdd).not.toHaveBeenCalled();
  });

  it("uses the current version, not the slug", async () => {
    const open = vi.fn();
    const r = renderWithApp(<AddButton listing={listingSummary({ currentVersion: 7 })} live open={open} />);
    await r.user.click(screen.getByRole("button", { name: "Add to ButteryAI" }));
    expect(open).toHaveBeenCalledWith(`butteryai://marketplace/add?listing=${IDS.listing}&version=7`);
  });

  it("non-installable says it can't be added yet and offers nothing to open", () => {
    const open = vi.fn();
    renderWithApp(<AddButton listing={listingSummary({ installable: false })} live open={open} />);
    expect(screen.getByText("Can't be added yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add to ButteryAI" })).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("a listing id that is not a UUID is never put in a link", () => {
    renderWithApp(<AddButton listing={listingSummary({ id: "x&version=9" })} live open={vi.fn()} />);
    expect(screen.getByText("Can't be added yet")).toBeTruthy();
  });

  it("shows Get ButteryAI when the app never takes focus", () => {
    vi.useFakeTimers();
    renderWithApp(<AddButton listing={listingSummary()} live open={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to ButteryAI" }));
    expect(screen.queryByRole("link", { name: "Get ButteryAI" })).toBeNull();
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("link", { name: "Get ButteryAI" }).getAttribute("href")).toBe("https://www.butteryai.com/download");
  });

  it("no fallback when the window blurs after the click", () => {
    vi.useFakeTimers();
    renderWithApp(<AddButton listing={listingSummary()} live open={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to ButteryAI" }));
    act(() => {
      window.dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole("link", { name: "Get ButteryAI" })).toBeNull();
  });

  it("unmounting cancels a pending fallback", () => {
    vi.useFakeTimers();
    const r = renderWithApp(<AddButton listing={listingSummary()} live open={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to ButteryAI" }));
    r.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
