import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useResource } from "./useResource";

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("useResource", () => {
  it("ignores a stale load that resolves after deps changed", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const load = vi.fn((id: number) => (id === 1 ? first.promise : second.promise));
    const { result, rerender } = renderHook(({ id }) => useResource(() => load(id), [id]), { initialProps: { id: 1 } });
    expect(result.current.status).toBe("loading");
    rerender({ id: 2 });
    await act(async () => second.resolve("two"));
    await act(async () => first.resolve("one"));
    expect(result.current).toMatchObject({ status: "ready", data: "two" });
  });
  it("reports errors", async () => {
    const boom = new Error("x");
    const { result } = renderHook(() => useResource(() => Promise.reject(boom), []));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error).toBe(boom);
  });
  it("reload reruns the load and keeps data while loading", async () => {
    let n = 0;
    const later = deferred<number>();
    const load = vi.fn(() => (++n === 1 ? Promise.resolve(1) : later.promise));
    const { result } = renderHook(() => useResource(load, []));
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => result.current.reload());
    expect(result.current).toMatchObject({ status: "loading", data: 1 });
    await act(async () => later.resolve(2));
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ status: "ready", data: 2 });
  });
  it("clears data when deps change", async () => {
    const pending = deferred<string>();
    const { result, rerender } = renderHook(({ id }) => useResource(() => (id === 1 ? Promise.resolve("one") : pending.promise), [id]), {
      initialProps: { id: 1 },
    });
    await waitFor(() => expect(result.current.data).toBe("one"));
    rerender({ id: 2 });
    expect(result.current.status).toBe("loading");
    expect(result.current.data).toBeUndefined();
  });
  it("setData replaces the data in place", async () => {
    const { result } = renderHook(() => useResource(() => Promise.resolve({ n: 1 }), []));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.setData((d) => (d ? { n: d.n + 1 } : d)));
    expect(result.current.data).toEqual({ n: 2 });
  });
});
