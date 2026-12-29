import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDeepLink, addTarget, startAddFlow } from "./addFlow";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("builds the deep link", () => {
  expect(addDeepLink("ABC-1", 3)).toBe("butteryai://marketplace/add?listing=ABC-1&version=3");
});
it("shows the fallback after 1.5 s when the app never takes focus", () => {
  const open = vi.fn();
  const onFallback = vi.fn();
  startAddFlow({ listingID: "A", version: 1, open, onFallback, win: window });
  expect(open).toHaveBeenCalledWith("butteryai://marketplace/add?listing=A&version=1");
  vi.advanceTimersByTime(1499);
  expect(onFallback).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2);
  expect(onFallback).toHaveBeenCalledTimes(1);
});
it("cancels the fallback when the window loses focus", () => {
  const onFallback = vi.fn();
  startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback, win: window });
  window.dispatchEvent(new Event("blur"));
  vi.advanceTimersByTime(5000);
  expect(onFallback).not.toHaveBeenCalled();
});
it("the returned cancel stops the fallback", () => {
  const onFallback = vi.fn();
  startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback, win: window })();
  vi.advanceTimersByTime(5000);
  expect(onFallback).not.toHaveBeenCalled();
});
it("cancels the fallback on pagehide", () => {
  const onFallback = vi.fn();
  startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback, win: window });
  window.dispatchEvent(new Event("pagehide"));
  vi.advanceTimersByTime(5000);
  expect(onFallback).not.toHaveBeenCalled();
});
it("cancels the fallback when the document becomes hidden, not on a visible change", () => {
  const onFallback = vi.fn();
  const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback, win: window });
  document.dispatchEvent(new Event("visibilitychange"));
  state.mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(5000);
  expect(onFallback).not.toHaveBeenCalled();
  state.mockRestore();
});
it("listens before opening, so a blur during open still cancels", () => {
  const onFallback = vi.fn();
  startAddFlow({ listingID: "A", version: 1, open: () => window.dispatchEvent(new Event("blur")), onFallback, win: window });
  vi.advanceTimersByTime(5000);
  expect(onFallback).not.toHaveBeenCalled();
});
it("removes its listeners once the fallback fires", () => {
  const remove = vi.spyOn(window, "removeEventListener");
  startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback: vi.fn(), win: window });
  vi.advanceTimersByTime(1500);
  expect(remove.mock.calls.map((c) => c[0]).sort()).toEqual(["blur", "pagehide"]);
  remove.mockRestore();
});

describe("startAddFlow onEnd", () => {
  it("fires once when the fallback shows", () => {
    const onEnd = vi.fn();
    const onFallback = vi.fn();
    startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback, onEnd, win: window });
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });
  it("fires once when the window blurs, even if pagehide follows", () => {
    const onEnd = vi.fn();
    startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback: vi.fn(), onEnd, win: window });
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("pagehide"));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it("fires when the returned cancel is called", () => {
    const onEnd = vi.fn();
    startAddFlow({ listingID: "A", version: 1, open: vi.fn(), onFallback: vi.fn(), onEnd, win: window })();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("addTarget", () => {
  const id = "6F9619FF-8B86-D011-B42D-00C04FC964FF";
  it("accepts a UUID listing id and a positive version", () => {
    expect(addTarget({ id, currentVersion: 2 })).toEqual({ listingID: id, version: 2 });
    expect(addTarget({ id: id.toLowerCase(), currentVersion: 1_000_000 })).toEqual({ listingID: id.toLowerCase(), version: 1_000_000 });
  });
  it.each([
    ["contract-reviewer", 1],
    [`${id}&version=9`, 1],
    [`${id}#x`, 1],
    ["", 1],
    [id, 0],
    [id, -1],
    [id, 1.5],
    [id, 1_000_001],
    [id, Number.NaN],
  ])("rejects id %j version %j", (listingID, currentVersion) => {
    expect(addTarget({ id: listingID, currentVersion })).toBeNull();
  });
});
