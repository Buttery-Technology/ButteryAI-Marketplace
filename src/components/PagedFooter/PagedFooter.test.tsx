import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { PagedList } from "@/hooks/usePagedList";
import { PagedFooter } from "./PagedFooter";

type Item = { id: string };
const list = (over: Partial<PagedList<Item>> = {}): PagedList<Item> => ({
  items: [{ id: "a" }],
  setItems: vi.fn(),
  hasMore: false,
  loading: false,
  failure: null,
  loadMore: vi.fn(),
  retry: vi.fn(),
  ...over,
});
const footer = (l: PagedList<Item>) =>
  render(<PagedFooter list={l} empty="Nothing yet." loadingText="Loading things." moreLabel="Load more things" />);

describe("PagedFooter", () => {
  it("a failure shows the error message and Try again calls retry, with no Load more", async () => {
    const l = list({ failure: { err: new ApiError(429, "RATE_LIMITED", "x") }, hasMore: true });
    footer(l);
    expect(screen.getByRole("alert").textContent).toContain("Too many requests. Try again in a minute.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(l.retry).toHaveBeenCalledTimes(1);
    expect(l.loadMore).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Load more things" })).toBeNull();
    expect(screen.queryByText("Nothing yet.")).toBeNull();
  });

  it("shows the empty text only when nothing is loading or failed", () => {
    const { rerender } = footer(list({ items: [] }));
    expect(screen.getByText("Nothing yet.")).toBeTruthy();
    rerender(<PagedFooter list={list({ items: [], loading: true })} empty="Nothing yet." loadingText="Loading things." moreLabel="Load more things" />);
    expect(screen.queryByText("Nothing yet.")).toBeNull();
    expect(screen.getByText("Loading things.")).toBeTruthy();
  });

  it("Load more calls loadMore when there is more", async () => {
    const l = list({ hasMore: true });
    footer(l);
    await userEvent.click(screen.getByRole("button", { name: "Load more things" }));
    expect(l.loadMore).toHaveBeenCalledTimes(1);
  });
});
