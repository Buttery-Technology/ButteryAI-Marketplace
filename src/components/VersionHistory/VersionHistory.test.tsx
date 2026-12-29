import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { VersionRef } from "@/api/types";
import { T0 } from "@/test/fixtures";
import { renderWithApp } from "@/test/render";
import { VersionHistory } from "./VersionHistory";

const versions: VersionRef[] = [
  { number: 1, changelog: "First **version**.", createdAt: T0 },
  { number: 3, changelog: "Adds evals.", createdAt: "2026-12-26T09:00:00Z" },
  { number: 2, changelog: "", createdAt: "2026-12-24T09:00:00Z" },
];

describe("VersionHistory", () => {
  it("lists newest first with dates and plain-text changelogs", () => {
    renderWithApp(<VersionHistory versions={versions} current={3} viewing={3} />, { route: "/systems/a", path: "/systems/:slug" });
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => within(li).getByRole("link").textContent)).toEqual(["Version 3", "Version 2", "Version 1"]);
    expect(within(items[0]).getByText("Dec 26, 2026")).toBeTruthy();
    expect(within(items[2]).getByText("First **version**.")).toBeTruthy();
  });

  it("marks the current version and links the others to ?version=<n>", () => {
    renderWithApp(<VersionHistory versions={versions} current={3} viewing={3} />, { route: "/systems/a", path: "/systems/:slug" });
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]).getByText("Current")).toBeTruthy();
    expect(within(items[0]).getByRole("link").getAttribute("href")).toBe("/systems/a");
    expect(within(items[2]).getByRole("link", { name: "Version 1" }).getAttribute("href")).toBe("/systems/a?version=1");
    expect(within(items[2]).queryByText("Current")).toBeNull();
  });

  it("selecting a version sets ?version", async () => {
    const r = renderWithApp(<VersionHistory versions={versions} current={3} viewing={3} />, {
      route: "/systems/a",
      path: "/systems/:slug",
    });
    await r.user.click(screen.getByRole("link", { name: "Version 1" }));
    expect(r.location()).toBe("/systems/a?version=1");
  });

  it("the version being viewed is aria-current", () => {
    renderWithApp(<VersionHistory versions={versions} current={3} viewing={1} />, {
      route: "/systems/a?version=1",
      path: "/systems/:slug",
    });
    expect(screen.getByRole("link", { name: "Version 1" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Version 3" }).getAttribute("aria-current")).toBeNull();
  });
});
