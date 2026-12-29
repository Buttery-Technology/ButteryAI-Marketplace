import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Comment, CommentRequest, Page } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { comment, IDS, page, profile } from "@/test/fixtures";
import { renderWithApp, signedIn, type SessionOverrides } from "@/test/render";
import { Discussion } from "./Discussion";

const kim = signedIn({ profile: profile({ handle: "kim_1", displayName: "Kim" }) });
const lee = signedIn({ profile: profile({ handle: "lee_2", displayName: "Lee" }) });
const REPLY = "6A9D7D0F-7EF6-46C7-9D8E-556BC811F97C";
const NEW = "7BAE8E1A-8F07-47D8-AE9F-667CD922A08D";

type Opts = { initial?: Page<Comment>; session?: SessionOverrides; api?: Parameters<typeof fakeApi>[0] };
const show = ({ initial = page([comment()]), session = lee, api = {} }: Opts = {}) =>
  renderWithApp(<Discussion listingID={IDS.listing} initial={initial} />, { api: fakeApi(api), session });

describe("Discussion", () => {
  it("renders comments and nested replies through the sanitizer", () => {
    show({
      initial: page([
        comment({
          body: "Top <img src=x onerror=alert(1)> **bold**",
          replies: [comment({ id: REPLY, parentID: IDS.comment, author: { handle: "ana_3", displayName: "Ana" }, body: "A reply." })],
        }),
      ]),
    });
    const [top] = screen.getAllByRole("article");
    expect(top.querySelector("strong")?.textContent).toBe("bold");
    expect(top.querySelector("img")).toBeNull();
    const nested = within(top).getByRole("list", { name: "Replies" });
    expect(within(nested).getByText("A reply.")).toBeTruthy();
    expect(within(nested).getByRole("link", { name: "Ana" }).getAttribute("href")).toBe("/@ana_3");
  });

  it("posts a top-level comment and shows it first", async () => {
    const postComment = vi.fn(async (_id: string, body: CommentRequest) =>
      comment({ id: NEW, author: { handle: "lee_2", displayName: "Lee" }, body: body.body }),
    );
    const r = show({ api: { postComment } });
    await r.user.type(screen.getByLabelText("Add a comment"), "Works on leases too.");
    await r.user.click(screen.getByRole("button", { name: "Post comment" }));
    expect(postComment).toHaveBeenCalledWith(IDS.listing, { body: "Works on leases too." });
    await waitFor(() => expect(screen.getAllByRole("article")[0].textContent).toContain("Works on leases too."));
    expect((screen.getByLabelText("Add a comment") as HTMLTextAreaElement).value).toBe("");
  });

  it("a posted comment replaces a listed copy whose id differs only in case", async () => {
    const postComment = vi.fn(async (_id: string, body: CommentRequest) =>
      comment({ id: NEW, author: { handle: "lee_2", displayName: "Lee" }, body: body.body }),
    );
    const r = show({
      initial: page([comment({ id: NEW.toLowerCase(), author: { handle: "lee_2", displayName: "Lee" }, body: "Old copy." })]),
      api: { postComment },
    });
    await r.user.type(screen.getByLabelText("Add a comment"), "Fresh copy.");
    await r.user.click(screen.getByRole("button", { name: "Post comment" }));
    await waitFor(() => expect(screen.getAllByRole("article")[0].textContent).toContain("Fresh copy."));
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  it("posts a reply with parentID and nests it", async () => {
    const postComment = vi.fn(async (_id: string, body: CommentRequest) =>
      comment({ id: REPLY, parentID: body.parentID, author: { handle: "lee_2", displayName: "Lee" }, body: body.body, replies: undefined }),
    );
    const r = show({ api: { postComment } });
    await r.user.click(screen.getByRole("button", { name: "Reply" }));
    await r.user.type(screen.getByLabelText("Reply to Kim"), "Yes, NDAs work.");
    await r.user.click(screen.getByRole("button", { name: "Post reply" }));
    expect(postComment).toHaveBeenCalledWith(IDS.listing, { body: "Yes, NDAs work.", parentID: IDS.comment });
    const nested = await screen.findByRole("list", { name: "Replies" });
    expect(within(nested).getByText("Yes, NDAs work.")).toBeTruthy();
    expect(screen.queryByLabelText("Reply to Kim")).toBeNull();
  });

  it("replies have no Reply button of their own", () => {
    show({ initial: page([comment({ replies: [comment({ id: REPLY, parentID: IDS.comment, body: "Nested." })] })]) });
    expect(screen.getAllByRole("button", { name: "Reply" })).toHaveLength(1);
  });

  it("over 2000 characters disables posting", async () => {
    const r = show();
    await r.user.click(screen.getByLabelText("Add a comment"));
    await r.user.paste("x".repeat(2001));
    expect((screen.getByRole("button", { name: "Post comment" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("the author deletes their own comment after confirming; others get Report", async () => {
    const deleteComment = vi.fn(async (_id: string) => {});
    const r = show({ session: kim, api: { deleteComment } });
    const item = screen.getByRole("article");
    expect(within(item).queryByRole("button", { name: "Report" })).toBeNull();
    await r.user.click(within(item).getByRole("button", { name: "Delete" }));
    await r.user.click(within(item).getByRole("button", { name: "Delete comment" }));
    expect(deleteComment).toHaveBeenCalledWith(IDS.comment);
    await waitFor(() => expect(screen.queryByRole("article")).toBeNull());
  });

  it("a deleted reply leaves its parent", async () => {
    const deleteComment = vi.fn(async (_id: string) => {});
    const r = show({
      session: lee,
      api: { deleteComment },
      initial: page([comment({ replies: [comment({ id: REPLY, parentID: IDS.comment, author: { handle: "lee_2", displayName: "Lee" }, body: "Mine." })] })]),
    });
    await r.user.click(screen.getByRole("button", { name: "Delete" }));
    await r.user.click(screen.getByRole("button", { name: "Delete comment" }));
    expect(deleteComment).toHaveBeenCalledWith(REPLY);
    await waitFor(() => expect(screen.queryByText("Mine.")).toBeNull());
    expect(screen.getByText("Does it handle NDAs?")).toBeTruthy();
  });

  it("someone else's comment has Report and no Delete", () => {
    show();
    const item = screen.getByRole("article");
    expect(within(item).getByRole("button", { name: "Report" })).toBeTruthy();
    expect(within(item).queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("signed out sees a sign-in link and no composer or Reply", () => {
    show({ session: { status: "signedOut" } });
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByLabelText("Add a comment")).toBeNull();
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
  });

  it("signed in without a profile is sent to /me", () => {
    show({ session: signedIn() });
    expect(screen.getByRole("link", { name: "Set up your profile" }).getAttribute("href")).toBe("/me");
  });

  it("Load more asks for the next top-level page", async () => {
    const older = comment({ id: NEW, body: "Older." });
    const listComments = vi.fn(async () => page([older], { offset: 1, total: 2 }));
    const r = show({ initial: page([comment()], { hasMore: true, total: 2 }), api: { listComments } });
    await r.user.click(screen.getByRole("button", { name: "Load more comments" }));
    expect(await screen.findByText("Older.")).toBeTruthy();
    expect(listComments).toHaveBeenCalledWith(IDS.listing, { limit: 20, offset: 1 });
  });

  it("an empty discussion says so", () => {
    show({ initial: page([]) });
    expect(screen.getByText("No comments yet.")).toBeTruthy();
  });
});
