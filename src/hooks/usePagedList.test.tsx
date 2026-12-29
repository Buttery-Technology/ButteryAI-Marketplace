import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Page } from "@/api/types";
import { usePagedList, type PageFetcher } from "./usePagedList";

type Item = { id: string };
const items = (...ids: string[]): Item[] => ids.map((id) => ({ id }));
const pageOf = (list: Item[], hasMore: boolean, offset = 0): Page<Item> => ({ items: list, total: 0, offset, limit: 20, hasMore });

describe("usePagedList", () => {
  it("uses the initial page without fetching", () => {
    const fetchPage = vi.fn<PageFetcher<Item>>();
    const { result } = renderHook(() => usePagedList(fetchPage, pageOf(items("a", "b"), true)));
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("loads the first page on mount when there is no initial page", async () => {
    const fetchPage = vi.fn<PageFetcher<Item>>(async () => pageOf(items("a"), false));
    const { result } = renderHook(() => usePagedList(fetchPage));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith({ limit: 20, offset: 0 });
    expect(result.current.items).toEqual(items("a"));
  });

  it("loadMore appends from offset = items.length, drops duplicate ids and stops when hasMore is false", async () => {
    const fetchPage = vi.fn<PageFetcher<Item>>(async () => pageOf(items("b", "c"), false, 2));
    const { result } = renderHook(() => usePagedList(fetchPage, pageOf(items("a", "b"), true), { pageSize: 2 }));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchPage).toHaveBeenCalledWith({ limit: 2, offset: 2 });
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(result.current.hasMore).toBe(false);
  });

  it("treats ids that differ only in case as the same item", async () => {
    const fetchPage = vi.fn<PageFetcher<Item>>(async () =>
      pageOf(items("6f9619ff-8b86-d011-b42d-00c04fc964ff", "c"), false, 1),
    );
    const { result } = renderHook(() => usePagedList(fetchPage, pageOf(items("6F9619FF-8B86-D011-B42D-00C04FC964FF"), true)));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items.map((i) => i.id)).toEqual(["6F9619FF-8B86-D011-B42D-00C04FC964FF", "c"]);
  });

  it("a failed page keeps the items and sets failure; retry asks for the same offset and clears it", async () => {
    const boom = new Error("down");
    const fetchPage = vi
      .fn<PageFetcher<Item>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(pageOf(items("c"), false, 2));
    const { result } = renderHook(() => usePagedList(fetchPage, pageOf(items("a", "b"), true)));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.failure).not.toBeNull());
    expect(result.current.failure?.err).toBe(boom);
    expect(result.current.loading).toBe(false);
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "b"]);
    act(() => result.current.retry());
    expect(result.current.failure).toBeNull();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchPage.mock.calls.map(([q]) => q.offset)).toEqual([2, 2]);
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(result.current.failure).toBeNull();
  });

  it("a failed first load can be retried from offset 0", async () => {
    const fetchPage = vi
      .fn<PageFetcher<Item>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(pageOf(items("a"), false));
    const { result } = renderHook(() => usePagedList(fetchPage));
    await waitFor(() => expect(result.current.failure).not.toBeNull());
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.items).toEqual(items("a")));
    expect(fetchPage.mock.calls.map(([q]) => q.offset)).toEqual([0, 0]);
  });

  it("setItems after a delete moves the next offset back", async () => {
    const fetchPage = vi.fn<PageFetcher<Item>>(async () => pageOf(items("d"), false));
    const { result } = renderHook(() => usePagedList(fetchPage, pageOf(items("a", "b", "c"), true)));
    act(() => result.current.setItems((have) => have.filter((i) => i.id !== "b")));
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "c"]);
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchPage).toHaveBeenCalledWith({ limit: 20, offset: 2 });
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "c", "d"]);
  });

  it("ignores loadMore while a page is in flight", async () => {
    let resolve: (p: Page<Item>) => void = () => {};
    const fetchPage = vi.fn<PageFetcher<Item>>(() => new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => usePagedList(fetchPage, pageOf(items("a"), true)));
    act(() => result.current.loadMore());
    act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenCalledTimes(1);
    await act(async () => resolve(pageOf(items("b"), false)));
    expect(result.current.items.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("uses the latest fetcher", async () => {
    const first = vi.fn<PageFetcher<Item>>(async () => pageOf([], false));
    const second = vi.fn<PageFetcher<Item>>(async () => pageOf(items("z"), false));
    const { result, rerender } = renderHook(({ f }) => usePagedList(f, pageOf(items("a"), true)), { initialProps: { f: first } });
    rerender({ f: second });
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items.map((i) => i.id)).toEqual(["a", "z"]));
    expect(first).not.toHaveBeenCalled();
  });
});
