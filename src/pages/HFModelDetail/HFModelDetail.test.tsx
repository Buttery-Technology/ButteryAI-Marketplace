import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { HFInfo } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS, T0, hfInfo, listingDetail, listingSummary } from "@/test/fixtures";
import { renderWithApp, signedOut } from "@/test/render";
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

const renderHF = (api: Api, route = "/models/hf/meta-llama/Llama-3.1-8B") =>
  renderWithApp(<HFModelDetail />, { api, route, path: "/models/hf/:owner/:repo", session: signedOut });

const fact = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;

afterEach(() => Reflect.deleteProperty(navigator, "share"));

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

  it("sets the page title", async () => {
    renderHF(hfApi().api);
    await screen.findByRole("heading", { level: 1 });
    expect(document.title).toBe("meta-llama/Llama-3.1-8B · ButteryAI Marketplace");
  });
});
