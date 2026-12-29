import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { createClient } from "@/api/client";
import { ApiProvider } from "@/api/context";
import { makeApi } from "@/api/marketplace";
import { SessionProvider } from "@/session/SessionContext";
import { fakeApi } from "@/test/fakeApi";
import { page, profile } from "@/test/fixtures";
import { renderWithApp, signedIn } from "@/test/render";
import { Header } from "./Header";

describe("Header", () => {
  it("signed out shows Sign in to www login and no Publish", () => {
    renderWithApp(<Header />);
    const signIn = screen.getByRole("link", { name: "Sign in" });
    expect(signIn.getAttribute("href")).toMatch(/^https:\/\/www\.butteryai\.com\/login\?next=/);
    expect(screen.queryByRole("link", { name: "Publish" })).toBeNull();
    expect(screen.queryByRole("link", { name: /staff/i })).toBeNull();
  });

  it("signed in non-staff shows Publish, the handle and no Staff link; never asks for the queue", async () => {
    const errors = vi.spyOn(console, "error");
    renderWithApp(<Header />, { session: signedIn({ profile: profile({ handle: "kim_1" }) }) });
    expect(screen.getByRole("link", { name: "Publish" }).getAttribute("href")).toBe("/publish");
    expect(screen.getByRole("link", { name: "@kim_1" }).getAttribute("href")).toBe("/me");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /staff/i })).toBeNull();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("non-staff never calls staffListings (spy)", () => {
    const staffListings = vi.fn(async () => page([]));
    renderWithApp(<Header />, { api: fakeApi({ staffListings }), session: signedIn() });
    expect(staffListings).not.toHaveBeenCalled();
  });

  it("staff sees Staff with the in-review count", async () => {
    const staffListings = vi.fn(async () => page([], { total: 3 }));
    renderWithApp(<Header />, { api: fakeApi({ staffListings }), session: signedIn({ isStaff: true }) });
    const link = await screen.findByRole("link", { name: /staff/i });
    expect(link.getAttribute("href")).toBe("/staff");
    await waitFor(() => expect(link.textContent).toContain("3"));
    expect(staffListings).toHaveBeenCalledWith({ status: "inReview", limit: 1 });
  });

  it("without a profile links to /me to set one up", () => {
    renderWithApp(<Header />, { session: signedIn() });
    expect(screen.getByRole("link", { name: "Your profile" }).getAttribute("href")).toBe("/me");
  });

  it("Sign out calls the session", async () => {
    const r = renderWithApp(<Header />, { session: signedIn() });
    await r.user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(r.session.signOut).toHaveBeenCalledTimes(1);
  });

  it("never renders an email even when users/me returned one", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.endsWith("/users/me")
        ? { id: "U1", email: "kim@example.com", name: "Kim", systemAccessLevel: "super" }
        : url.includes("/staff/listings")
          ? { items: [], total: 2, offset: 0, limit: 1, hasMore: false }
          : { profile: { id: "P", handle: "kim_1", displayName: "Kim", createdAt: "x", listingCount: 0 }, contentPolicyVersion: "v", limits: {} };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    const client = createClient({ apiRoot: "https://x.test/api", fetchFn });
    const api = makeApi(client);
    render(
      <MemoryRouter>
        <ApiProvider api={api}>
          <SessionProvider client={client} api={api}>
            <Header />
          </SessionProvider>
        </ApiProvider>
      </MemoryRouter>,
    );
    await screen.findByRole("link", { name: "@kim_1" });
    await waitFor(() => expect(screen.getByRole("link", { name: /staff/i }).textContent).toContain("2"));
    expect(document.body.textContent).not.toMatch(/@[\w-]+\.[a-z]{2,}/i);
    expect(document.body.innerHTML).not.toContain("kim@example.com");
  });
});
