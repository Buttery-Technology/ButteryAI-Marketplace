import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { renderWithApp } from "@/test/render";
import { Removed } from "./Removed";

describe("Removed", () => {
  it("says the listing was removed and links home, with no reason or publisher", () => {
    renderWithApp(<Removed />);
    expect(screen.getByText("This listing was removed.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /home|browse/i }).getAttribute("href")).toBe("/");
  });
});

describe("ErrorView", () => {
  it("404 renders NotFound", () => {
    renderWithApp(<ErrorView error={new ApiError(404, "NOT_FOUND", "server text")} />);
    expect(screen.getByText(/couldn't find/i)).toBeTruthy();
    expect(document.body.textContent).not.toContain("server text");
  });
  it("410 renders Removed", () => {
    renderWithApp(<ErrorView error={new ApiError(410, "LISTING_REMOVED", "gone")} />);
    expect(screen.getByText("This listing was removed.")).toBeTruthy();
  });
  it("401 renders a Sign in link", () => {
    renderWithApp(<ErrorView error={new ApiError(401, "UNAUTHORIZED", "x")} />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toMatch(/^https:\/\/www\.butteryai\.com\/login\?next=/);
  });
  it("500 renders the errorMessage text, never the server text", () => {
    const err = new ApiError(500, undefined, "<html>boom</html>");
    renderWithApp(<ErrorView error={err} />);
    expect(screen.getByText(errorMessage(err))).toBeTruthy();
    expect(document.body.textContent).not.toContain("boom");
  });
  it("offers Try again when given onRetry", async () => {
    const onRetry = vi.fn();
    const r = renderWithApp(<ErrorView error={new ApiError(0, undefined, "net")} onRetry={onRetry} />);
    await r.user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
