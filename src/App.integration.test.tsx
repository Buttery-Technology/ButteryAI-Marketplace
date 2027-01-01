import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fakeApi } from "@/test/fakeApi";
import { IDS, hfInfo, listingDetail, listingSummary, modelEntry, page } from "@/test/fixtures";
import { renderWithApp } from "@/test/render";
import App from "./App";

describe("listing redirects", () => {
  it("sends an hfModel listing opened by id to its Hugging Face page, taking the repo from the title", async () => {
    const hf = listingDetail({ id: IDS.listing2, slug: undefined, kind: "hfModel", title: "owner/repo", provider: undefined, model: undefined });
    const getListing = vi.fn(async () => hf);
    const getHF = vi.fn(async () => ({ info: hfInfo({ repoID: "owner/repo" }), listing: listingSummary({ ...hf }) }));
    const r = renderWithApp(<App />, { api: fakeApi({ getListing, getHF }), route: `/systems/${IDS.listing2}` });
    expect((await screen.findByRole("heading", { level: 1, name: "owner/repo" })).textContent).toBe("owner/repo");
    expect(r.location()).toBe("/models/hf/owner/repo");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(getListing).toHaveBeenCalledWith(IDS.listing2);
    expect(getHF).toHaveBeenCalledWith("owner", "repo");
    expect(screen.queryByText("We couldn't find that.")).toBeNull();
  });

  it("sends a model listing opened by id to its model page", async () => {
    const entry = modelEntry();
    const model = listingDetail({ ...entry.listing, slug: undefined });
    const getListing = vi.fn(async () => model);
    const listModels = vi.fn(async () => page([entry]));
    const r = renderWithApp(<App />, { api: fakeApi({ getListing, listModels }), route: `/systems/${IDS.listing2}` });
    expect((await screen.findByRole("heading", { level: 1, name: "GPT-5" })).textContent).toBe("GPT-5");
    expect(r.location()).toBe("/models/openai/gpt-5");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(listModels).toHaveBeenCalledWith({ provider: "openai", modelId: "gpt-5" });
  });

  it("shows not found for an hfModel listing whose title is not a repository", async () => {
    const bad = listingDetail({ id: IDS.listing2, slug: undefined, kind: "hfModel", title: "not a repo", provider: undefined, model: undefined });
    const r = renderWithApp(<App />, { api: fakeApi({ getListing: vi.fn(async () => bad) }), route: `/systems/${IDS.listing2}` });
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
    await waitFor(() => expect(r.location()).toBe(`/systems/${IDS.listing2}`));
  });
});
