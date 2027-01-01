import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { fakeApi } from "@/test/fakeApi";
import { IDS } from "@/test/fixtures";
import { renderWithApp, signedIn } from "@/test/render";
import { FavoriteButton } from "./FavoriteButton";

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("FavoriteButton", () => {
  it("signed out renders a sign-in link and no toggle", () => {
    renderWithApp(<FavoriteButton listingID={IDS.listing} initial={false} />);
    expect(screen.getByRole("link", { name: "Sign in to favorite" }).getAttribute("href")).toMatch(/^https:\/\/www\.butteryai\.com\//);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("while the session loads the toggle is disabled", () => {
    renderWithApp(<FavoriteButton listingID={IDS.listing} initial={false} />, { session: { status: "loading" } });
    expect((screen.getByRole("button", { name: "Favorite" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("toggles on optimistically and stays on when the request succeeds", async () => {
    const d = deferred();
    const favorite = vi.fn(() => d.promise);
    const r = renderWithApp(<FavoriteButton listingID={IDS.listing} initial={false} />, {
      api: fakeApi({ favorite }),
      session: signedIn(),
    });
    await r.user.click(screen.getByRole("button", { name: "Favorite" }));
    const button = screen.getByRole("button", { name: "Favorited" }) as HTMLButtonElement;
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.disabled).toBe(true);
    expect(favorite).toHaveBeenCalledWith(IDS.listing);
    d.resolve();
    await waitFor(() => expect(button.disabled).toBe(false));
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("rolls back on 409 LIMIT_REACHED with its message", async () => {
    const d = deferred();
    const r = renderWithApp(<FavoriteButton listingID={IDS.listing} initial={false} />, {
      api: fakeApi({ favorite: () => d.promise }),
      session: signedIn(),
    });
    await r.user.click(screen.getByRole("button", { name: "Favorite" }));
    expect(screen.getByRole("button", { name: "Favorited" }).getAttribute("aria-pressed")).toBe("true");
    d.reject(new ApiError(409, "LIMIT_REACHED", "x"));
    expect(await screen.findByText("You've reached a limit for your account.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Favorite" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("unfavorites when already on", async () => {
    const unfavorite = vi.fn(async () => {});
    const r = renderWithApp(<FavoriteButton listingID={IDS.listing} initial />, {
      api: fakeApi({ unfavorite }),
      session: signedIn(),
    });
    await r.user.click(screen.getByRole("button", { name: "Favorited" }));
    expect(unfavorite).toHaveBeenCalledWith(IDS.listing);
    expect(await screen.findByRole("button", { name: "Favorite" })).toBeTruthy();
  });
});
