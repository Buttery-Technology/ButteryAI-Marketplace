import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { HFInfo, ReviewRequest } from "@/api/types";
import { config } from "@/lib/config";
import { fakeApi } from "@/test/fakeApi";
import { IDS, T0, hfInfo, listingDetail, listingSummary, profile, review } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { HFModelDetail } from "./HFModelDetail";

const listing = listingSummary({
  id: IDS.listing2,
  slug: undefined,
  kind: "hfModel",
  title: "meta-llama/Llama-3.1-8B",
  publisher: undefined,
});

const info = hfInfo({
  baseModels: ["meta-llama/Llama-3.1-8B-Instruct", "not a repo"],
  relation: "finetune",
  lastModified: T0,
  downloads: 1234567,
  likes: 50,
});

function hfApi(over: Partial<Api> = {}, i: HFInfo = info) {
  const getHF = vi.fn(async () => ({ info: i, listing }));
  const getListing = vi.fn(async () => listingDetail({ ...listing }));
  return { api: fakeApi({ getHF, getListing, ...over }), getHF, getListing };
}

const renderHF = (api: Api, route = "/models/hf/meta-llama/Llama-3.1-8B", session = signedOut) =>
  renderWithApp(<HFModelDetail />, { api, route, path: "/models/hf/:owner/:repo", session });

const header = () => screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;

const fact = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;

afterEach(() => {
  config.appHandlerLive = false;
  Reflect.deleteProperty(navigator, "share");
});

describe("HFModelDetail", () => {
  it("shows every fact the repository reports", async () => {
    const { api, getHF } = hfApi();
    renderHF(api);
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("meta-llama/Llama-3.1-8B");
    expect(getHF).toHaveBeenCalledWith("meta-llama", "Llama-3.1-8B");
    expect(screen.getByText("on Hugging Face")).toBeTruthy();
    expect(fact("License").textContent).toBe("llama3.1");
    expect(fact("Access").textContent).toBe("Gated");
    expect(fact("Relation").textContent).toBe("Fine-tune");
    expect(fact("Downloads").textContent).toBe("1,234,567");
    expect(fact("Likes").textContent).toBe("50");
    expect(fact("Last modified").textContent).toBe("Dec 22, 2026");
    expect(fact("Pinned version").textContent).toBe("d04e592bb4f6");
    expect(fact("Scores").textContent).toBe("Not scored yet.");
    expect(fact("Price").textContent).toBe("Free");
  });

  it("links base models that are repositories and leaves the rest as text", async () => {
    renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    const row = fact("Base models");
    const link = within(row).getByRole("link", { name: "meta-llama/Llama-3.1-8B-Instruct" });
    expect(link.getAttribute("href")).toBe("/models/hf/meta-llama/Llama-3.1-8B-Instruct");
    expect(within(row).getByText("not a repo").closest("a")).toBeNull();
  });

  it("omits facts the repository doesn't report", async () => {
    const bare = hfInfo({ license: undefined, lastModified: undefined, relation: undefined, gated: false, baseModels: [] });
    renderHF(hfApi({}, bare).api);
    await screen.findByRole("heading", { level: 1 });
    for (const label of ["License", "Last modified", "Relation", "Base models", "Access"]) {
      expect(screen.queryByText(label, { selector: "dt" })).toBeNull();
    }
  });

  it("says deploy is coming and offers no deploy control", async () => {
    renderHF(hfApi().api);
    expect(await screen.findByText("Deploy from Hugging Face is coming")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /deploy/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /deploy/i })).toBeNull();
  });

  it("links to Hugging Face by repository id, not by the reported url", async () => {
    const odd = hfInfo({ url: "javascript:alert(1)" });
    renderHF(hfApi({}, odd).api);
    const link = await screen.findByRole("link", { name: "Open on Hugging Face" });
    expect(link.getAttribute("href")).toBe("https://huggingface.co/meta-llama/Llama-3.1-8B");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("omits the link when the repository id is malformed", async () => {
    renderHF(hfApi({}, hfInfo({ repoID: "a/../b" })).api);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("link", { name: "Open on Hugging Face" })).toBeNull();
  });

  it("warns when the information is stale", async () => {
    renderHF(hfApi({}, hfInfo({ stale: true })).api);
    expect(await screen.findByText("Information may be out of date")).toBeTruthy();
  });

  it("stays quiet when the information is current", async () => {
    renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("Information may be out of date")).toBeNull();
  });

  it("explains a repository Hugging Face doesn't have", async () => {
    const { api } = hfApi({
      getHF: async () => {
        throw new ApiError(404, "HF_NOT_FOUND", "gone");
      },
    });
    renderHF(api);
    expect(await screen.findByText("That repository wasn't found on Hugging Face.")).toBeTruthy();
    expect(screen.queryByText("We couldn't find that.")).toBeNull();
  });

  it("shows not found for a plain 404", async () => {
    const { api } = hfApi({
      getHF: async () => {
        throw new ApiError(404, undefined, "gone");
      },
    });
    renderHF(api);
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
  });

  it("shows the Hugging Face outage with Try again", async () => {
    const getHF = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(502, "HF_UNAVAILABLE", "bad gateway"))
      .mockResolvedValue({ info, listing });
    const r = renderHF(hfApi({ getHF }).api);
    expect(await screen.findByText("Hugging Face isn't responding. Try again later.")).toBeTruthy();
    await r.user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(getHF).toHaveBeenCalledTimes(2);
  });

  it("rejects a malformed repository without calling the API", async () => {
    const { api, getHF } = hfApi();
    renderHF(api, "/models/hf/owner/bad%20name");
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
    expect(getHF).not.toHaveBeenCalled();
  });

  it("shows reviews and discussion through the listing", async () => {
    const { api, getListing } = hfApi();
    renderHF(api);
    expect(await screen.findByText("Caught two auto-renewal clauses.")).toBeTruthy();
    expect(getListing).toHaveBeenCalledWith(IDS.listing2);
    expect(screen.getByText("Does it handle NDAs?")).toBeTruthy();
  });

  it("shares the Hugging Face page, not a system path", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const r = renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    await r.user.click(screen.getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith({
      title: "meta-llama/Llama-3.1-8B",
      url: "https://marketplace.butteryai.com/models/hf/meta-llama/Llama-3.1-8B",
    });
  });

  it("adds through the Add button, which waits for the app handler", async () => {
    renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    const add = within(header()).getByRole("button", { name: "Add to ButteryAI" }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(screen.getByText("Coming in ButteryAI 1.2.9")).toBeTruthy();
  });

  it("enables the Add button once the handler is live", async () => {
    config.appHandlerLive = true;
    renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    expect((within(header()).getByRole("button", { name: "Add to ButteryAI" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("link", { name: "Add to ButteryAI" })).toBeNull();
  });

  it("says a repository that can't be installed can't be added yet", async () => {
    const closed = { ...listing, installable: false };
    renderHF(hfApi({ getHF: vi.fn(async () => ({ info, listing: closed })) }).api);
    await screen.findByRole("heading", { level: 1 });
    expect(within(header()).getByText("Can't be added yet")).toBeTruthy();
    expect(within(header()).queryByRole("button", { name: "Add to ButteryAI" })).toBeNull();
  });

  it("offers favorite, share and report in the header once the listing loads", async () => {
    renderHF(hfApi().api, undefined, signedIn());
    const favorite = await screen.findByRole("button", { name: "Favorite" });
    expect(favorite.getAttribute("aria-pressed")).toBe("false");
    expect(within(header()).getByRole("button", { name: "Share" })).toBeTruthy();
    expect(within(header()).getByRole("button", { name: "Report" })).toBeTruthy();
  });

  it("asks a signed-out visitor to sign in to favorite and to report", async () => {
    const r = renderHF(hfApi().api);
    expect((await screen.findByRole("link", { name: "Sign in to favorite" })).getAttribute("href")).toContain("/login?next=");
    await r.user.click(within(header()).getByRole("button", { name: "Report" }));
    expect(within(screen.getByRole("dialog", { name: "Report" })).getByRole("link", { name: "Sign in" })).toBeTruthy();
  });

  it("reports the Hugging Face listing", async () => {
    const report = vi.fn(async () => ({ id: IDS.report }));
    const r = renderHF(hfApi({ report }).api, undefined, signedIn());
    await screen.findByRole("button", { name: "Favorite" });
    await r.user.click(within(header()).getByRole("button", { name: "Report" }));
    const dialog = screen.getByRole("dialog", { name: "Report" });
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "spam");
    await r.user.click(within(dialog).getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(report).toHaveBeenCalledWith({ targetType: "listing", targetID: IDS.listing2, reason: "spam" }));
  });

  it("offers a writable review composer to a signed-in reviewer with a profile", async () => {
    const postReview = vi.fn(async (_id: string, body: ReviewRequest) => review({ id: IDS.review, ...body }));
    const r = renderHF(hfApi({ postReview }).api, undefined, signedIn({ profile: profile() }));
    await r.user.type(await screen.findByLabelText("How did it go"), "Runs fine locally.");
    await r.user.click(screen.getByRole("button", { name: "Post review" }));
    await waitFor(() => expect(postReview).toHaveBeenCalledWith(IDS.listing2, { whereUsed: "", howItWent: "Runs fine locally." }));
  });

  it("sets the page title", async () => {
    renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    expect(document.title).toBe("meta-llama/Llama-3.1-8B · ButteryAI Marketplace");
  });
});
