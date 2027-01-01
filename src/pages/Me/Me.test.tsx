import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { ListingStatus, ListingSummary } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingSummary, page, profile, review } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut, type SessionOverrides } from "@/test/render";
import { Me } from "./Me";

const mine = profile({ handle: "kim_1", displayName: "Kim Lee", bio: "Contracts." });

function meApi(over: Partial<Api> = {}) {
  const putProfile = vi.fn(async () => mine);
  const myListings = vi.fn(async () => page<ListingSummary>([]));
  const myFavorites = vi.fn(async () => page<ListingSummary>([]));
  const myReviews = vi.fn(async () => page([]));
  return { api: fakeApi({ putProfile, myListings, myFavorites, myReviews, ...over }), putProfile, myListings, myFavorites, myReviews };
}

const renderMe = (api: Api, session: SessionOverrides = signedIn({ profile: mine })) => renderWithApp(<Me />, { api, session, route: "/me" });

const withStatus = (status: ListingStatus, n: number): ListingSummary =>
  listingSummary({ id: `00000000-0000-0000-0000-00000000010${n}`, slug: `system-${n}`, title: `System ${n}`, status });

describe("Me", () => {
  it("asks a signed-out visitor to sign in and calls nothing", () => {
    const { api, myListings } = meApi();
    renderMe(api, signedOut);
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to manage your profile." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toContain("/login?next=");
    expect(myListings).not.toHaveBeenCalled();
  });

  it("renders nothing while the session loads", () => {
    const { api } = meApi();
    const { container } = renderMe(api, { status: "loading" });
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  describe("without a profile", () => {
    const renderNew = () => {
      const m = meApi();
      const view = renderMe(m.api, signedIn());
      return { ...m, ...view };
    };

    it("asks for a handle and calls no account lists", () => {
      const { myListings, myFavorites, myReviews } = renderNew();
      const handle = screen.getByLabelText("Handle") as HTMLInputElement;
      expect(handle.disabled).toBe(false);
      expect(myListings).not.toHaveBeenCalled();
      expect(myFavorites).not.toHaveBeenCalled();
      expect(myReviews).not.toHaveBeenCalled();
    });

    it("links the Content Policy and keeps Save disabled until it is checked", async () => {
      const { user } = renderNew();
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.type(screen.getByLabelText("Display name"), "Kim Lee");
      const save = screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement;
      expect(save.disabled).toBe(true);
      expect(screen.getByRole("link", { name: "Content Policy" }).getAttribute("href")).toBe("https://buttery.technology/content-policy");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      expect(save.disabled).toBe(false);
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      expect(save.disabled).toBe(true);
    });

    it("saves the profile with the policy accepted and refreshes the session", async () => {
      const { user, putProfile, session } = renderNew();
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.type(screen.getByLabelText("Display name"), "  Kim Lee ");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      await user.click(screen.getByRole("button", { name: "Save profile" }));
      await waitFor(() =>
        expect(putProfile).toHaveBeenCalledWith({ handle: "kim_1", displayName: "Kim Lee", acceptContentPolicy: true }),
      );
      await waitFor(() => expect(session.refresh).toHaveBeenCalledTimes(1));
      expect((await screen.findByRole("status")).textContent).toBe("Saved.");
    });

    it("sends the avatar and bio when filled in", async () => {
      const { user, putProfile } = renderNew();
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.type(screen.getByLabelText("Display name"), "Kim Lee");
      await user.type(screen.getByLabelText("Avatar URL (optional)"), "https://example.com/kim.png");
      await user.type(screen.getByLabelText("Bio (optional)"), "Contracts.");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      await user.click(screen.getByRole("button", { name: "Save profile" }));
      await waitFor(() =>
        expect(putProfile).toHaveBeenCalledWith({
          handle: "kim_1",
          displayName: "Kim Lee",
          avatarURL: "https://example.com/kim.png",
          bio: "Contracts.",
          acceptContentPolicy: true,
        }),
      );
    });

    it.each([
      ["Kim", /lowercase/i],
      ["ab", /3 to 30/],
      ["admin", /reserved/i],
    ])("rejects the handle %s before sending", async (value, message) => {
      const { user, putProfile } = renderNew();
      await user.type(screen.getByLabelText("Handle"), value);
      await user.type(screen.getByLabelText("Display name"), "Kim Lee");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      expect(screen.getByText(message)).toBeTruthy();
      expect((screen.getByLabelText("Handle") as HTMLInputElement).getAttribute("aria-invalid")).toBe("true");
      expect((screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement).disabled).toBe(true);
      expect(putProfile).not.toHaveBeenCalled();
    });

    it.each(["http://example.com/a.png", "javascript:alert(1)", "example.com/a.png"])("rejects the avatar URL %s", async (url) => {
      const { user } = renderNew();
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.type(screen.getByLabelText("Display name"), "Kim Lee");
      await user.type(screen.getByLabelText("Avatar URL (optional)"), url);
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      expect(screen.getByText("Use an https:// link to an image.")).toBeTruthy();
      expect((screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("needs a display name", async () => {
      const { user } = renderNew();
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      expect((screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows the taken-handle message and does not retry", async () => {
      const putProfile = vi.fn(async () => {
        throw new ApiError(409, "HANDLE_TAKEN", "taken");
      });
      const m = meApi({ putProfile });
      const { user, session } = renderMe(m.api, signedIn());
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.type(screen.getByLabelText("Display name"), "Kim Lee");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      await user.click(screen.getByRole("button", { name: "Save profile" }));
      expect((await screen.findByRole("alert")).textContent).toBe("That handle is taken. Try another.");
      expect(putProfile).toHaveBeenCalledTimes(1);
      expect(session.refresh).not.toHaveBeenCalled();
      expect((screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("disables the form while saving", async () => {
      let release!: () => void;
      const putProfile = vi.fn(() => new Promise<typeof mine>((res) => (release = () => res(mine))));
      const m = meApi({ putProfile });
      const { user } = renderMe(m.api, signedIn());
      await user.type(screen.getByLabelText("Handle"), "kim_1");
      await user.type(screen.getByLabelText("Display name"), "Kim Lee");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      await user.click(screen.getByRole("button", { name: "Save profile" }));
      expect((await screen.findByRole("button", { name: "Saving" }) as HTMLButtonElement).disabled).toBe(true);
      release();
      await screen.findByRole("status");
    });
  });

  describe("with a profile", () => {
    it("locks the handle and fills the other fields", async () => {
      const { api } = meApi();
      renderMe(api);
      const handle = screen.getByLabelText("Handle") as HTMLInputElement;
      expect(handle.value).toBe("kim_1");
      expect(handle.disabled).toBe(true);
      expect((screen.getByLabelText("Display name") as HTMLInputElement).value).toBe("Kim Lee");
      expect((screen.getByLabelText("Bio (optional)") as HTMLTextAreaElement).value).toBe("Contracts.");
      expect(screen.getByRole("link", { name: "View your public profile" }).getAttribute("href")).toBe("/@kim_1");
    });

    it("updates the profile under the existing handle", async () => {
      const { api, putProfile } = meApi();
      const { user, session } = renderMe(api);
      const name = screen.getByLabelText("Display name");
      await user.clear(name);
      await user.type(name, "Kim L.");
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      await user.click(screen.getByRole("button", { name: "Save profile" }));
      await waitFor(() =>
        expect(putProfile).toHaveBeenCalledWith({ handle: "kim_1", displayName: "Kim L.", bio: "Contracts.", acceptContentPolicy: true }),
      );
      await waitFor(() => expect(session.refresh).toHaveBeenCalled());
    });

    it("shows the immutable-handle message from the server", async () => {
      const putProfile = vi.fn(async () => {
        throw new ApiError(409, "HANDLE_IMMUTABLE", "immutable");
      });
      const { api } = meApi({ putProfile });
      const { user } = renderMe(api);
      await user.click(screen.getByRole("checkbox", { name: "I've read the Content Policy" }));
      await user.click(screen.getByRole("button", { name: "Save profile" }));
      expect((await screen.findByRole("alert")).textContent).toBe("Your handle can't be changed once it's set.");
    });

    it("lists my systems with what is happening to each", async () => {
      const statuses: ListingStatus[] = ["inReview", "hidden", "removed", "public", "draft"];
      const myListings = vi.fn(async (_q?: { offset?: number }) => page(statuses.map((s, i) => withStatus(s, i))));
      const { api } = meApi({ myListings });
      renderMe(api);
      expect(await screen.findByText("System 0")).toBeTruthy();
      expect(myListings).toHaveBeenCalledWith({ limit: 24, offset: 0 });
      const row = (n: number) => screen.getByText(`System ${n}`).closest("li") as HTMLElement;
      expect(within(row(0)).getByText("In review. First listings are usually reviewed within a day.")).toBeTruthy();
      expect(within(row(1)).getByText("Hidden by staff.")).toBeTruthy();
      expect(within(row(2)).getByText("Removed.")).toBeTruthy();
      expect(within(row(3)).getByText("Live.")).toBeTruthy();
      expect(within(row(4)).getByText("Draft.")).toBeTruthy();
      expect(within(row(0)).getByRole("link", { name: "Edit" }).getAttribute("href")).toBe("/systems/system-0/edit");
      expect(within(row(3)).getByRole("link", { name: "System 3" }).getAttribute("href")).toBe("/systems/system-3");
      expect(within(row(2)).queryByRole("link")).toBeNull();
    });

    it("lists favorites and reviews", async () => {
      const { api } = meApi({
        myFavorites: vi.fn(async () => page([listingSummary({ title: "Saved One" })])),
        myReviews: vi.fn(async () => page([review({ howItWent: "Worked well." })])),
      });
      renderMe(api);
      expect(await screen.findByRole("link", { name: /Saved One/ })).toBeTruthy();
      expect(await screen.findByText("Worked well.")).toBeTruthy();
      expect(screen.getByRole("link", { name: "View the listing" }).getAttribute("href")).toBe(`/systems/${IDS.listing}`);
    });

    it("says so when the lists are empty", async () => {
      const { api } = meApi();
      renderMe(api);
      expect(await screen.findByText("You haven't published a system yet.")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Publish one" }).getAttribute("href")).toBe("/publish");
      expect(await screen.findByText("No favorites yet.")).toBeTruthy();
      expect(await screen.findByText("You haven't written a review yet.")).toBeTruthy();
    });

    it("pages my systems and my reviews with Load more", async () => {
      const SECOND = "7B6A5948-3A2B-4C1D-9E0F-1A2B3C4D5E6F";
      const myListings = vi.fn(async (q?: { offset?: number }) =>
        q?.offset
          ? page([withStatus("public", 2)], { offset: 24, limit: 24, total: 25, hasMore: false })
          : page([withStatus("public", 1)], { offset: 0, limit: 24, total: 25, hasMore: true }),
      );
      const myReviews = vi.fn(async (q?: { offset?: number }) =>
        q?.offset
          ? page([review({ id: SECOND, howItWent: "Second review text." })], { offset: 20, limit: 20, total: 21, hasMore: false })
          : page([review({ howItWent: "First review text." })], { offset: 0, limit: 20, total: 21, hasMore: true }),
      );
      const { api } = meApi({ myListings, myReviews });
      const { user } = renderMe(api);
      await screen.findByText("System 1");
      await user.click(screen.getByRole("button", { name: "Load more systems" }));
      expect(await screen.findByText("System 2")).toBeTruthy();
      expect(screen.getByText("System 1")).toBeTruthy();
      expect(myListings).toHaveBeenLastCalledWith({ limit: 24, offset: 1 });
      await screen.findByText("First review text.");
      await user.click(screen.getByRole("button", { name: "Load more reviews" }));
      expect(await screen.findByText("Second review text.")).toBeTruthy();
      expect(myReviews).toHaveBeenLastCalledWith({ limit: 20, offset: 1 });
    });

    it("keeps the other lists when one fails and retries only that one", async () => {
      const myListings = vi
        .fn()
        .mockRejectedValueOnce(new ApiError(500, undefined, "boom"))
        .mockResolvedValue(page([withStatus("public", 0)]));
      const { api, myFavorites } = meApi({ myListings });
      const { user } = renderMe(api);
      expect(await screen.findByText("Something went wrong on our side. Try again.")).toBeTruthy();
      expect(await screen.findByText("No favorites yet.")).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("System 0")).toBeTruthy();
      expect(myFavorites).toHaveBeenCalledTimes(1);
    });
  });
});
