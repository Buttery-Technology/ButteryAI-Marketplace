import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { ModelEntry, ReviewRequest } from "@/api/types";
import { config } from "@/lib/config";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingDetail, modelEntry, page, profile, review } from "@/test/fixtures";
import { renderWithApp, signedIn, signedOut } from "@/test/render";
import { ModelDetail } from "./ModelDetail";

const entry = modelEntry({ maxOutputTokens: 128000, querySupport: ["text", "image"], categories: ["coding", "research"] });
const detail = listingDetail({ ...entry.listing, viewer: { isPublisher: false, isStaff: false, favorited: false } });

function modelApi(over: Partial<Api> = {}, entries: ModelEntry[] = [entry]) {
  const listModels = vi.fn(async () => page(entries));
  const getListing = vi.fn(async () => detail);
  return { api: fakeApi({ listModels, getListing, ...over }), listModels, getListing };
}

const renderModel = (api: Api, route = "/models/openai/gpt-5", session = signedOut) =>
  renderWithApp(<ModelDetail />, { api, route, path: "/models/:provider/*", session });

const header = () => screen.getByRole("heading", { level: 1, name: "GPT-5" }).closest("header") as HTMLElement;

const fact = (label: string) => (screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement).textContent;

afterEach(() => {
  config.appHandlerLive = false;
  Reflect.deleteProperty(navigator, "share");
});

describe("ModelDetail", () => {
  it("looks the model up by provider and id and shows its facts", async () => {
    const { api, listModels, getListing } = modelApi();
    renderModel(api);
    expect((await screen.findByRole("heading", { level: 1, name: "GPT-5" })).textContent).toBe("GPT-5");
    expect(listModels).toHaveBeenCalledWith({ provider: "openai", modelId: "gpt-5" });
    expect(fact("Provider")).toBe("OpenAI");
    expect(fact("Family")).toBe("gpt");
    expect(fact("Tier")).toBe("Frontier");
    expect(fact("Context window")).toBe("400,000 tokens");
    expect(fact("Output limit")).toBe("128,000 tokens");
    expect(fact("Query support")).toBe("Text, Image");
    expect(fact("Categories")).toBe("Coding, Research");
    expect(fact("Price")).toBe("Uses ButteryAI credits");
    expect(within(header()).queryByText("Free")).toBeNull();
    expect(within(header()).getByText("OpenAI")).toBeTruthy();
    await waitFor(() => expect(getListing).toHaveBeenCalledWith(IDS.listing2));
  });

  it("names providers the catalog spells in lower case", async () => {
    renderModel(modelApi({}, [modelEntry({ provider: "meta", modelId: "gpt-5" })]).api, "/models/meta/gpt-5");
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    expect(fact("Provider")).toBe("Meta");
  });

  it("omits facts the catalog doesn't list", async () => {
    const bare = modelEntry({ family: undefined, contextWindowSize: undefined, maxOutputTokens: undefined, categories: [] });
    renderModel(modelApi({}, [bare]).api);
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    for (const label of ["Family", "Context window", "Output limit", "Categories"]) {
      expect(screen.queryByText(label, { selector: "dt" })).toBeNull();
    }
  });

  it("passes a model id with slashes through", async () => {
    const nested = modelEntry({ provider: "openrouter", modelId: "meta/llama-3", name: "Llama 3" });
    const { api, listModels } = modelApi({}, [nested]);
    renderModel(api, "/models/openrouter/meta/llama-3");
    await screen.findByRole("heading", { level: 1, name: "Llama 3" });
    expect(listModels).toHaveBeenCalledWith({ provider: "openrouter", modelId: "meta/llama-3" });
  });

  it("shows not found when no entry matches exactly", async () => {
    const { api } = modelApi({}, [modelEntry({ modelId: "gpt-5-mini" }), modelEntry({ provider: "azure" })]);
    renderModel(api);
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "GPT-5" })).toBeNull();
  });

  it("shows not found when the API says 404", async () => {
    const { api } = modelApi({
      listModels: async () => {
        throw new ApiError(404, undefined, "no");
      },
    });
    renderModel(api);
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
  });

  it("offers Try again when the catalog fails", async () => {
    const listModels = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503, undefined, "down"))
      .mockResolvedValue(page([entry]));
    const { api } = modelApi({ listModels });
    const r = renderModel(api);
    await r.user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "GPT-5" })).toBeTruthy();
    expect(listModels).toHaveBeenCalledTimes(2);
  });

  it("never shows a score", async () => {
    renderModel(modelApi().api);
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    expect(fact("Scores")).toBe("Not scored yet.");
    expect(document.body.textContent).not.toMatch(/\b\d+(\.\d+)?\s*\/\s*(10|100)\b/);
  });

  it("shows the Add control only when the model is addable", async () => {
    const first = renderModel(modelApi().api);
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    expect((screen.getByRole("button", { name: "Add to ButteryAI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Coming in ButteryAI 1.2.9")).toBeTruthy();
    first.unmount();

    renderModel(modelApi({}, [modelEntry({ addable: false })]).api);
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    expect(screen.queryByText("Add to ButteryAI")).toBeNull();
    expect(screen.queryByText("Coming in ButteryAI 1.2.9")).toBeNull();
  });

  it("enables the Add button, not a bare link, once the handler is live", async () => {
    config.appHandlerLive = true;
    renderModel(modelApi().api);
    const add = (await screen.findByRole("button", { name: "Add to ButteryAI" })) as HTMLButtonElement;
    expect(add.disabled).toBe(false);
    expect(screen.queryByRole("link", { name: "Add to ButteryAI" })).toBeNull();
    expect(screen.queryByText("Coming in ButteryAI 1.2.9")).toBeNull();
  });

  it("shows reviews and discussion for the model listing", async () => {
    renderModel(modelApi().api);
    expect(await screen.findByText("Caught two auto-renewal clauses.")).toBeTruthy();
    expect(screen.getByText("Does it handle NDAs?")).toBeTruthy();
  });

  it("keeps the facts when reviews fail to load", async () => {
    const getListing = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(429, undefined, "slow"))
      .mockResolvedValue(detail);
    const r = renderModel(modelApi({ getListing }).api);
    expect(await screen.findAllByText("Too many requests. Try again in a minute.")).toHaveLength(2);
    expect(fact("Context window")).toBe("400,000 tokens");
    await r.user.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(await screen.findByText("Caught two auto-renewal clauses.")).toBeTruthy();
  });

  it("offers favorite, share and report in the header once the listing loads", async () => {
    renderModel(modelApi().api, "/models/openai/gpt-5", signedIn());
    const favorite = await screen.findByRole("button", { name: "Favorite" });
    expect(favorite.getAttribute("aria-pressed")).toBe("false");
    const head = favorite.closest("header") as HTMLElement;
    expect(within(head).getByRole("button", { name: "Share" })).toBeTruthy();
    expect(within(head).getByRole("button", { name: "Report" })).toBeTruthy();
  });

  it("does not offer Favorite until the listing has loaded", async () => {
    const getListing = vi.fn(() => new Promise<never>(() => {}));
    renderModel(modelApi({ getListing }).api, "/models/openai/gpt-5", signedIn());
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    expect(screen.queryByRole("button", { name: "Favorite" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Sign in to favorite" })).toBeNull();
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("starts from the viewer's favorite state", async () => {
    const favorited = listingDetail({ ...entry.listing, viewer: { isPublisher: false, isStaff: false, favorited: true } });
    renderModel(modelApi({ getListing: vi.fn(async () => favorited) }).api, "/models/openai/gpt-5", signedIn());
    expect((await screen.findByRole("button", { name: "Favorited" })).getAttribute("aria-pressed")).toBe("true");
  });

  it("asks a signed-out visitor to sign in to favorite and report", async () => {
    const r = renderModel(modelApi().api);
    const signIn = await screen.findByRole("link", { name: "Sign in to favorite" });
    expect(signIn.getAttribute("href")).toContain("/login?next=");
    await r.user.click(within(header()).getByRole("button", { name: "Report" }));
    expect(within(screen.getByRole("dialog", { name: "Report" })).getByRole("link", { name: "Sign in" }).getAttribute("href")).toContain(
      "/login?next=",
    );
  });

  it("reports the listing behind the model", async () => {
    const report = vi.fn(async () => ({ id: IDS.report }));
    const r = renderModel(modelApi({ report }).api, "/models/openai/gpt-5", signedIn());
    await screen.findByRole("button", { name: "Favorite" });
    await r.user.click(within(header()).getByRole("button", { name: "Report" }));
    const dialog = screen.getByRole("dialog", { name: "Report" });
    await r.user.selectOptions(within(dialog).getByLabelText("Reason"), "spam");
    await r.user.click(within(dialog).getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(report).toHaveBeenCalledWith({ targetType: "listing", targetID: IDS.listing2, reason: "spam" }));
  });

  it("shares a model page at its model path", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const r = renderModel(modelApi().api);
    await r.user.click(await screen.findByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith({ title: "GPT-5", url: "https://marketplace.butteryai.com/models/openai/gpt-5" });
  });

  it("offers a writable review composer to a signed-in reviewer with a profile", async () => {
    const postReview = vi.fn(async (_id: string, body: ReviewRequest) => review({ id: IDS.review, ...body }));
    const r = renderModel(modelApi({ postReview }).api, "/models/openai/gpt-5", signedIn({ profile: profile() }));
    await r.user.type(await screen.findByLabelText("How did it go"), "Solid for contracts.");
    await r.user.click(screen.getByRole("button", { name: "Post review" }));
    await waitFor(() => expect(postReview).toHaveBeenCalledWith(IDS.listing2, { whereUsed: "", howItWent: "Solid for contracts." }));
  });

  it("asks a signed-out visitor to sign in to review and to join the discussion", async () => {
    renderModel(modelApi().api);
    await screen.findByText("Caught two auto-renewal clauses.");
    expect(screen.queryByLabelText("How did it go")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(0);
  });

  it("sets the page title", async () => {
    renderModel(modelApi().api);
    await screen.findByRole("heading", { level: 1, name: "GPT-5" });
    expect(document.title).toBe("GPT-5 · ButteryAI Marketplace");
  });
});
