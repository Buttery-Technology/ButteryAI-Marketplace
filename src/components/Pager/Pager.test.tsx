import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithApp } from "@/test/render";
import { Pager } from "./Pager";

describe("Pager", () => {
  it("renders nothing for a single page", () => {
    const { container } = renderWithApp(<Pager offset={0} limit={24} total={10} hasMore={false} onPage={vi.fn()} />);
    expect(container.querySelector("nav")).toBeNull();
  });

  it("offers Next on the first page and requests the following offset", async () => {
    const onPage = vi.fn<(offset: number) => void>();
    const r = renderWithApp(<Pager offset={0} limit={24} total={60} hasMore onPage={onPage} />);
    expect(screen.queryByRole("button", { name: "Previous" })).toBeNull();
    expect(screen.getByText("1 to 24 of 60")).toBeTruthy();
    await r.user.click(screen.getByRole("button", { name: "Next" }));
    expect(onPage).toHaveBeenCalledWith(24);
  });

  it("offers Previous on a later page and never goes below zero", async () => {
    const onPage = vi.fn<(offset: number) => void>();
    const r = renderWithApp(<Pager offset={30} limit={24} total={40} hasMore={false} onPage={onPage} />);
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    expect(screen.getByText("31 to 40 of 40")).toBeTruthy();
    await r.user.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPage).toHaveBeenCalledWith(6);
  });
});
