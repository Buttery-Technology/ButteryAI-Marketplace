import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Flash } from "./Flash";

function renderAt(state: unknown) {
  const seen: { state: unknown; href: string } = { state: undefined, href: "" };
  function Probe() {
    const loc = useLocation();
    seen.state = loc.state;
    seen.href = `${loc.pathname}${loc.search}`;
    return null;
  }
  render(
    <MemoryRouter initialEntries={[{ pathname: "/me", search: "?tab=systems", state }]}>
      <Probe />
      <Flash />
    </MemoryRouter>,
  );
  return { seen, user: userEvent.setup() };
}

describe("Flash", () => {
  it("a listing in review says it was submitted and when review happens", () => {
    renderAt({ flash: { kind: "published", title: "Code reviewer", status: "inReview" } });
    expect(screen.getByRole("status").textContent).toContain(
      "Code reviewer was submitted. First listings are usually reviewed within a day.",
    );
  });

  it("a public listing says it is published", () => {
    renderAt({ flash: { kind: "published", title: "Code reviewer", status: "public" } });
    expect(screen.getByRole("status").textContent).toContain("Code reviewer is published.");
  });

  it("covers saved and deleted", () => {
    renderAt({ flash: { kind: "saved" } });
    expect(screen.getByRole("status").textContent).toContain("Changes saved.");
  });

  it("says which listing was deleted", () => {
    renderAt({ flash: { kind: "deleted", title: "Code reviewer" } });
    expect(screen.getByRole("status").textContent).toContain("Code reviewer was deleted.");
  });

  it("dismiss hides it and clears the history state, keeping the address", async () => {
    const { seen, user } = renderAt({ flash: { kind: "published", title: "Code reviewer", status: "public" } });
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(seen.state).toBeNull();
    expect(seen.href).toBe("/me?tab=systems");
  });

  it.each([
    ["no state", null],
    ["no flash", { other: 1 }],
    ["an unknown kind", { flash: { kind: "nope" } }],
    ["a published flash without a title", { flash: { kind: "published", status: "public" } }],
    ["an unexpected status", { flash: { kind: "published", title: "X", status: "hidden" } }],
  ])("renders nothing for %s", (_name, state) => {
    renderAt(state);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
