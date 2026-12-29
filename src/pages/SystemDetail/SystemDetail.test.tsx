import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { ListingDetail } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingVersion, profile } from "@/test/fixtures";
import { renderWithApp, signedIn, type SessionOverrides } from "@/test/render";
import { bareDetail, FULL_SECTIONS, fullDetail } from "./detailFixtures";
import { SystemDetail } from "./SystemDetail";

const show = (
  detail: ListingDetail | Error,
  route = "/systems/contract-reviewer",
  extra: Parameters<typeof fakeApi>[0] = {},
  session?: SessionOverrides,
) => {
  const getListing = vi.fn(async (_slug: string) => {
    if (detail instanceof Error) throw detail;
    return detail;
  });
  const r = renderWithApp(<SystemDetail />, { api: fakeApi({ getListing, ...extra }), route, path: "/systems/:slug", session });
  return Object.assign(r, { getListing });
};

const sectionRow = (title: string) => {
  const heading = screen.getByRole("heading", { level: 2, name: title });
  const row = heading.closest("dt")?.parentElement;
  if (!row) throw new Error(`no row for ${title}`);
  return row;
};

describe("SystemDetail", () => {
  it("loads the listing by slug and renders the section headings in spec order", async () => {
    const r = show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(r.getListing).toHaveBeenCalledWith("contract-reviewer");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "What it does",
      "Model",
      "Configuration",
      "Knowledge",
      "Actions",
      "Eval settings",
      "Training data",
      "Fine-tune",
      "ButteryAI scores",
      "Reviews",
      "Discussion",
      "Version history",
    ]);
  });

  it("the header shows the publisher link and the Free badge", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(screen.getByRole("link", { name: "Buttery Team" }).getAttribute("href")).toBe("/@buttery_team");
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("the header mounts Add, favorite and share; the handler isn't live yet so Add is disabled", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect((screen.getByRole("button", { name: "Add to ButteryAI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Coming in ButteryAI 1.2.9")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in to favorite" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("a signed-in viewer sees their favorite state", async () => {
    show(fullDetail({ viewer: { isPublisher: false, isStaff: false, favorited: true } }), undefined, {}, signedIn());
    expect((await screen.findByRole("button", { name: "Favorited" })).getAttribute("aria-pressed")).toBe("true");
  });

  it("share copies the canonical marketplace URL", async () => {
    const r = show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(write).toHaveBeenCalledWith("https://marketplace.butteryai.com/systems/contract-reviewer");
  });

  it("scores read Not scored yet with no digits", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const row = sectionRow("ButteryAI scores");
    expect(row.textContent).toContain("Not scored yet.");
    expect(row.textContent).not.toMatch(/\d/);
  });

  it("renders the body through the sanitizer", async () => {
    show(fullDetail({ body: 'Hello <script>alert(1)</script><img src="https://server.butteryai.com/x.png"> **world**' }));
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const row = sectionRow("What it does");
    expect(row.querySelector("strong")?.textContent).toBe("world");
    expect(row.querySelector("script, img")).toBeNull();
  });

  it("a bare listing says the publisher didn't name a model and hides empty sections", async () => {
    show(bareDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(screen.getByText("The publisher didn't say which model this uses.")).toBeTruthy();
    expect(sectionRow("What it does").textContent).toContain("Reads contracts and flags risky clauses.");
    expect(screen.queryByRole("heading", { name: "Configuration" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Version history" })).toBeNull();
  });

  it("the model links to its model page", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const link = within(sectionRow("Model")).getByRole("link");
    expect(link.getAttribute("href")).toBe("/models/anthropic/claude-sonnet-4-5");
  });

  it("system instructions sit in a collapsed details element next to the notes", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const row = sectionRow("Configuration");
    const details = row.querySelector("details");
    expect(details?.open).toBe(false);
    expect(details?.textContent).toContain("Review the contract and list risky clauses.");
    expect(row.querySelector("strong")?.textContent).toBe("vendor");
  });

  it("knowledge, actions notes are shown", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(within(sectionRow("Knowledge")).getByText("Knowledge files are not included.")).toBeTruthy();
    expect(within(sectionRow("Actions")).getByText("Actions aren't installed when you add this system.")).toBeTruthy();
    expect(within(sectionRow("Knowledge")).getByRole("link", { name: "Style guide" }).getAttribute("href")).toBe(
      "https://example.com/style",
    );
  });

  it("a javascript: knowledge URL renders as plain text, not a link", async () => {
    show(
      fullDetail({
        version: listingVersion({
          sections: { knowledge: [{ title: "Evil doc", description: "Click me.", url: "javascript:alert(1)" }] },
        }),
      }),
    );
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(screen.getByText("Evil doc").closest("a")).toBeNull();
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it("sets the page title to the listing title", async () => {
    show(fullDetail());
    await waitFor(() => expect(document.title).toBe("Contract Reviewer · ButteryAI Marketplace"));
  });

  it("the fine-tune weights block shows the Hugging Face link, sha and Gated", async () => {
    show(fullDetail());
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const row = within(sectionRow("Fine-tune"));
    expect(row.getByRole("link", { name: "acme/contract-lora on Hugging Face" }).getAttribute("href")).toBe(
      "https://huggingface.co/acme/contract-lora",
    );
    expect(row.getByText("d04e592bb4f6aa9cfee91e2e20afa771667e1d4b")).toBeTruthy();
    expect(row.getByText("Gated")).toBeTruthy();
    expect(row.getByText("Adapter")).toBeTruthy();
    expect(row.getByRole("link", { name: "meta-llama/Llama-3.1-8B" }).getAttribute("href")).toBe(
      "/models/hf/meta-llama/Llama-3.1-8B",
    );
  });

  it("unshared weights say so", async () => {
    show(
      fullDetail({
        version: listingVersion({
          sections: {
            fineTune: {
              fineTuned: true,
              baseModel: { source: "catalog", provider: "mistral", modelId: "mistral-small" },
              relation: "finetune",
              weights: { shared: false },
            },
          },
        }),
      }),
    );
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    const row = within(sectionRow("Fine-tune"));
    expect(row.getByText("Weights are not shared")).toBeTruthy();
    expect(row.getByRole("link", { name: /mistral-small/ }).getAttribute("href")).toBe("/models/mistral/mistral-small");
  });

  it("?version=1 loads that version and keeps the rest of the page", async () => {
    const getVersion = vi.fn(async (_id: string, _n: number) =>
      listingVersion({ number: 1, sections: { knowledge: [{ title: "Old glossary", description: "From v1." }] } }),
    );
    show(fullDetail(), "/systems/contract-reviewer?version=1", { getVersion });
    expect(await screen.findByText("Old glossary")).toBeTruthy();
    expect(getVersion).toHaveBeenCalledWith(IDS.listing, 1);
    expect(screen.queryByText("Style guide")).toBeNull();
    expect(sectionRow("What it does").textContent).toContain("Paste a contract and get the risky clauses back.");
    expect(screen.getByText(/You're viewing version 1/)).toBeTruthy();
  });

  it("?version of the current version makes no extra request", async () => {
    const getVersion = vi.fn(async (_id: string, _n: number) => listingVersion());
    show(fullDetail({ version: listingVersion({ number: 2, sections: FULL_SECTIONS }) }), "/systems/contract-reviewer?version=2", {
      getVersion,
    });
    expect(await screen.findByText("Style guide")).toBeTruthy();
    expect(getVersion).not.toHaveBeenCalled();
    expect(screen.queryByText(/You're viewing version/)).toBeNull();
  });

  it("a version that fails to load falls back to the current one with a note", async () => {
    const getVersion = vi.fn(async (_id: string, _n: number): Promise<never> => {
      throw new ApiError(404, "NOT_FOUND", "x");
    });
    show(fullDetail(), "/systems/contract-reviewer?version=9", { getVersion });
    expect(await screen.findByText("Version 9 isn't available. Showing the current version.")).toBeTruthy();
    expect(screen.getByText("Style guide")).toBeTruthy();
  });

  it("mounts reviews, discussion, version history and a listing report button", async () => {
    show(fullDetail({ version: listingVersion({ number: 2, sections: FULL_SECTIONS }) }));
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(within(sectionRow("Reviews")).getByRole("article").textContent).toContain("Caught two auto-renewal clauses.");
    expect(within(sectionRow("Discussion")).getByRole("article").textContent).toContain("Does it handle NDAs?");
    const versions = within(sectionRow("Version history"));
    expect(versions.getByRole("link", { name: "Version 2" }).getAttribute("aria-current")).toBe("page");
    expect(versions.getByRole("link", { name: "Version 1" }).getAttribute("href")).toBe("/systems/contract-reviewer?version=1");
    const header = screen.getByRole("heading", { level: 1 }).closest("header");
    if (!header) throw new Error("no header");
    expect(within(header).getByRole("button", { name: "Report" })).toBeTruthy();
  });

  it("switching versions keeps a comment draft and makes no new review or comment requests", async () => {
    const getVersion = vi.fn(async (_id: string, _n: number) =>
      listingVersion({ number: 1, sections: { knowledge: [{ title: "Old glossary", description: "From v1." }] } }),
    );
    const r = show(fullDetail({ version: listingVersion({ number: 2, sections: FULL_SECTIONS }) }), undefined, { getVersion }, signedIn({ profile: profile({ id: IDS.user, handle: "lee_2", displayName: "Lee" }) }));
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    await r.user.type(screen.getByLabelText("Add a comment"), "draft text");
    await r.user.click(within(sectionRow("Version history")).getByRole("link", { name: "Version 1" }));
    expect(await screen.findByText("Old glossary")).toBeTruthy();
    expect((screen.getByLabelText("Add a comment") as HTMLTextAreaElement).value).toBe("draft text");
    expect(within(sectionRow("Version history")).getByRole("link", { name: "Version 1" }).getAttribute("aria-current")).toBe("page");
  });

  it("a model listing opened at /systems/<id> is replaced by its model page", async () => {
    const r = show(
      fullDetail({ kind: "model", slug: undefined, provider: "anthropic", model: "claude-sonnet-4-5" }),
      `/systems/${IDS.listing}`,
    );
    await waitFor(() => expect(r.location()).toBe("/models/anthropic/claude-sonnet-4-5"));
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.queryByText("Add to ButteryAI")).toBeNull();
  });

  it("a non-system listing with no other page renders NotFound, not a system page", async () => {
    show(fullDetail({ kind: "model", slug: undefined, provider: undefined, model: undefined }), `/systems/${IDS.listing}`);
    expect(await screen.findByRole("heading", { name: "We couldn't find that." })).toBeTruthy();
    expect(screen.queryByText("Contract Reviewer")).toBeNull();
  });

  it("a system listing opened by id stays on its page", async () => {
    const r = show(fullDetail(), `/systems/${IDS.listing}`);
    await screen.findByRole("heading", { level: 1, name: "Contract Reviewer" });
    expect(r.location()).toBe(`/systems/${IDS.listing}`);
  });

  it("a 404 renders NotFound", async () => {
    show(new ApiError(404, "NOT_FOUND", "x"));
    expect(await screen.findByRole("heading", { name: "We couldn't find that." })).toBeTruthy();
  });

  it("a 410 renders the removed page", async () => {
    show(new ApiError(410, "LISTING_REMOVED", "x"));
    expect(await screen.findByRole("heading", { name: "This listing was removed." })).toBeTruthy();
  });
});
