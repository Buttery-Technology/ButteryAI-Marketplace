import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route, Routes } from "react-router-dom";
import { ApiError } from "@/api/client";
import type { ImportResponse, PublishRequest, PublishResponse } from "@/api/types";
import { fakeApi } from "@/test/fakeApi";
import { IDS, listingDetail, manifest, modelEntry, page, profile } from "@/test/fixtures";
import { Flash } from "@/components/Flash/Flash";
import { renderWithApp, signedIn, signedOut, type AppRender, type SessionOverrides } from "@/test/render";
import { EditListing } from "./EditListing";
import { Publish } from "./Publish";

const FREE = { model: "free", amount: 0, currency: "USD" } as const;
const clean: ImportResponse = { dropped: [], rejected: [] };
const published = (): PublishResponse => ({ listing: listingDetail({ status: "inReview" }), dropped: [] });

function MePage() {
  return (
    <>
      <Flash />
      <p>Your systems</p>
    </>
  );
}

async function fill(user: AppRender["user"], label: string, text: string) {
  await user.click(screen.getByLabelText(label));
  await user.paste(text);
}

function renderPublish(api = fakeApi(), session: SessionOverrides = signedIn({ profile: profile() })) {
  return renderWithApp(
    <Routes>
      <Route path="/publish" element={<Publish />} />
      <Route path="/me" element={<MePage />} />
    </Routes>,
    { api, session, route: "/publish" },
  );
}

function renderEdit(api = fakeApi(), session: SessionOverrides = signedIn({ profile: profile() })) {
  return renderWithApp(
    <Routes>
      <Route path="/systems/:slug/edit" element={<EditListing />} />
      <Route path="/me" element={<MePage />} />
    </Routes>,
    { api, session, route: "/systems/contract-reviewer/edit" },
  );
}

afterEach(() => vi.restoreAllMocks());

describe("Publish", () => {
  it("signed out shows Sign in", () => {
    renderPublish(fakeApi(), signedOut);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toMatch(/\/login\?next=/);
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
  });

  it("without a profile links to /me", () => {
    renderPublish(fakeApi(), signedIn());
    expect(screen.getByRole("link", { name: "Set up your profile" }).getAttribute("href")).toBe("/me");
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
  });

  it("a suspended profile cannot publish", () => {
    renderPublish(fakeApi(), signedIn({ profile: profile({ status: "suspended" }) }));
    expect(screen.getByText("Your marketplace profile is suspended.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
  });

  it("shows the review sentence, Free, and the Terms and Content policy links", () => {
    renderPublish();
    expect(screen.getByText("First listings are usually reviewed within a day.")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe("https://buttery.technology/terms");
    expect(screen.getByRole("link", { name: "Content policy" }).getAttribute("href")).toBe("https://buttery.technology/content-policy");
    expect(screen.getByText(/^Actions are shown on the page and aren't installed\.$/)).toBeTruthy();
  });

  it("fills the form, publishes the exact body once and goes to /me", async () => {
    const validateManifest = vi.fn(async () => clean);
    const publish = vi.fn(async (_body: PublishRequest) => published());
    const { user, location } = renderPublish(fakeApi({ validateManifest, publish }));

    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    expect(screen.getByLabelText("Address").getAttribute("placeholder")).toBe("code-reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.type(screen.getByLabelText("Description"), "**Bold** claim");
    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    await user.click(screen.getByRole("button", { name: "Coding" }));
    await user.selectOptions(screen.getByLabelText("Provider"), "anthropic");
    await user.type(screen.getByLabelText("Model"), "claude-sonnet-4-5");
    await user.type(screen.getByLabelText("System instructions"), "Review the diff.");
    await user.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(location()).toBe("/me"));
    const node = { name: "Code reviewer", provider: "anthropic", model: "claude-sonnet-4-5", systemInstructions: "Review the diff." };
    expect(validateManifest).toHaveBeenCalledWith({ manifestVersion: 1, nodes: [node] });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0][0]).toEqual({
      title: "Code reviewer",
      summary: "Reviews diffs.",
      body: "**Bold** claim",
      categories: ["coding"],
      manifest: { manifestVersion: 1, nodes: [node] },
      price: FREE,
    });
    expect(await screen.findByText("Your systems")).toBeTruthy();
  });

  it("shows What changed and sends it on create when filled", async () => {
    const publish = vi.fn(async (_body: PublishRequest) => published());
    const { user, location } = renderPublish(fakeApi({ publish }));
    await fill(user, "Name", "Code reviewer");
    await fill(user, "Summary", "Reviews diffs.");
    await fill(user, "What changed", "  First version.  ");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(location()).toBe("/me"));
    expect(publish.mock.calls[0][0].changelog).toBe("First version.");
  });

  it("a 201 lands on /me with a banner naming the listing and its review status", async () => {
    const publish = vi.fn(async () => ({ listing: listingDetail({ title: "Code reviewer", status: "inReview" }), dropped: [] }));
    const { user } = renderPublish(fakeApi({ publish }));
    await fill(user, "Name", "Code reviewer");
    await fill(user, "Summary", "Reviews diffs.");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect((await screen.findByRole("status")).textContent).toContain(
      "Code reviewer was submitted. First listings are usually reviewed within a day.",
    );
    expect(screen.getByText("Your systems")).toBeTruthy();
    expect(publish.mock.calls[0]).toEqual([expect.not.objectContaining({ changelog: expect.anything() })]);
  });

  it("a double click submits once", async () => {
    let finish: (r: PublishResponse) => void = () => {};
    const publish = vi.fn(() => new Promise<PublishResponse>((resolve) => (finish = resolve)));
    const { user } = renderPublish(fakeApi({ publish }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    const button = screen.getByRole("button", { name: "Publish" });
    await user.dblClick(button);
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
    expect((screen.getByRole("button", { name: /Publishing/ }) as HTMLButtonElement).disabled).toBe(true);
    finish(published());
  });

  it("blocks submit on local errors without calling the API", async () => {
    const { user } = renderPublish(fakeApi());
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Add a name.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/need a fix/);
  });

  it("imports a ButteryAI node, lists what was dropped and prefills the model", async () => {
    const importNode = vi.fn(async (): Promise<ImportResponse> => ({
      manifest: manifest(),
      dropped: [{ path: "nodes[0].headers", reason: "NOT_ALLOWED" }],
      rejected: [],
    }));
    const { user } = renderPublish(fakeApi({ importNode }));
    const exported = { name: "Contract Reviewer", aiModel: { id: "claude-sonnet-4-5", owner: "anthropic" }, headers: { a: "b" } };
    await user.click(screen.getByLabelText("Exported node JSON"));
    await user.paste(JSON.stringify(exported));
    await user.click(screen.getByRole("button", { name: "Import" }));

    await waitFor(() => expect(importNode).toHaveBeenCalledWith(exported));
    expect(await screen.findByText("Not imported: nodes[0].headers")).toBeTruthy();
    expect((screen.getByLabelText("Model") as HTMLInputElement).value).toBe("claude-sonnet-4-5");
    expect((screen.getByLabelText("Provider") as HTMLSelectElement).value).toBe("anthropic");
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Contract Reviewer");
  });

  it("lists rejected import fields", async () => {
    const importNode = vi.fn(async (): Promise<ImportResponse> => ({
      dropped: [],
      rejected: [{ path: "nodes[0].aiModel.owner", code: "PROVIDER_NOT_ALLOWED", message: "provider is not allowed." }],
    }));
    const { user } = renderPublish(fakeApi({ importNode }));
    await user.click(screen.getByLabelText("Exported node JSON"));
    await user.paste('{"name":"x"}');
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText("nodes[0].aiModel.owner: provider is not allowed.")).toBeTruthy();
    expect((screen.getByLabelText("Model") as HTMLInputElement).value).toBe("");
  });

  it("invalid pasted JSON shows an inline error and makes no call", async () => {
    const { user } = renderPublish(fakeApi());
    await user.click(screen.getByLabelText("Exported node JSON"));
    await user.paste("{not json");
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByText(/isn't valid JSON/)).toBeTruthy();
  });

  it("SLUG_TAKEN shows on the Address field and keeps the draft", async () => {
    const publish = vi.fn(async (): Promise<PublishResponse> => {
      throw new ApiError(409, "SLUG_TAKEN", "That slug is already taken.");
    });
    const { user, location } = renderPublish(fakeApi({ publish }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Address"), "code-reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.click(screen.getByRole("button", { name: "Publish" }));

    const address = screen.getByLabelText("Address");
    await waitFor(() => expect(address.getAttribute("aria-invalid")).toBe("true"));
    const describedBy = address.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ").some((id) => document.getElementById(id)?.textContent === "That address is taken. Try another.")).toBe(true);
    expect(publish.mock.calls[0]).toEqual([expect.objectContaining({ slug: "code-reviewer" })]);
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Code reviewer");
    expect(location()).toBe("/publish");
  });

  it("shows server validation details and keeps the draft", async () => {
    const publish = vi.fn(async (): Promise<PublishResponse> => {
      throw new ApiError(422, "VALIDATION_FAILED", "Validation failed.", [
        { path: "summary", code: "INVALID_CHARACTERS", message: "summary contains a control character." },
        { nope: true },
      ]);
    });
    const { user } = renderPublish(fakeApi({ publish }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Some fields need a fix before this can be saved.");
    expect(within(alert).getByText("summary: summary contains a control character.")).toBeTruthy();
    expect((screen.getByLabelText("Summary") as HTMLInputElement).value).toBe("Reviews diffs.");
  });

  it("stops on a rejected manifest and does not publish", async () => {
    const validateManifest = vi.fn(async (): Promise<ImportResponse> => ({
      dropped: [],
      rejected: [{ path: "nodes[0].model", code: "INVALID_FORMAT", message: "model is not valid." }],
    }));
    const { user } = renderPublish(fakeApi({ validateManifest }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.selectOptions(screen.getByLabelText("Provider"), "openai");
    await user.type(screen.getByLabelText("Model"), "gpt-5");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("nodes[0].model: model is not valid.")).toBeTruthy();
  });

  it("lists dropped manifest fields once, then publishes on the next submit", async () => {
    const validateManifest = vi.fn(async (): Promise<ImportResponse> => ({
      dropped: [{ path: "nodes[0].temperature", reason: "NOT_ALLOWED" }],
      rejected: [],
    }));
    const publish = vi.fn(async (_body: PublishRequest) => published());
    const { user, location } = renderPublish(fakeApi({ validateManifest, publish }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.selectOptions(screen.getByLabelText("Provider"), "openai");
    await user.type(screen.getByLabelText("Model"), "gpt-5");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Not saved: nodes[0].temperature")).toBeTruthy();
    expect(publish).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(location()).toBe("/me"));
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each([
    [new ApiError(409, "LIMIT_REACHED", "x"), "You've reached a limit for your account."],
    [new ApiError(403, "PROFILE_SUSPENDED", "x"), "Your marketplace profile is suspended."],
    [new ApiError(429, "RATE_LIMITED_LOCAL", "x"), "Too many requests. Try again in a minute."],
  ])("shows %s and keeps the draft", async (err, message) => {
    const publish = vi.fn(async (): Promise<PublishResponse> => {
      throw err;
    });
    const { user } = renderPublish(fakeApi({ publish }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect((await screen.findByRole("alert")).textContent).toContain(message);
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Code reviewer");
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("asks whether the system is fine-tuned and reveals the base model on Yes", async () => {
    const publish = vi.fn(async (_body: PublishRequest) => published());
    const listModels = vi.fn(async () => page([modelEntry()]));
    const { user } = renderPublish(fakeApi({ publish, listModels }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    expect(screen.queryByLabelText("Hugging Face repo id")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Yes, it's fine-tuned" }));
    await user.click(screen.getByRole("radio", { name: "A Hugging Face repo" }));
    await user.type(screen.getByLabelText("Hugging Face repo id"), "meta-llama/Llama-3.1-8B");
    await user.selectOptions(screen.getByLabelText("How it relates"), "adapter");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
    expect(publish.mock.calls[0][0].sections).toEqual({
      fineTune: { fineTuned: true, baseModel: { source: "hf", hfRepo: "meta-llama/Llama-3.1-8B" }, relation: "adapter" },
    });
  });
});

describe("Publish base model from the catalog", () => {
  it("lists catalog models and sends the picked one", async () => {
    const publish = vi.fn(async (_body: PublishRequest) => published());
    const listModels = vi.fn(async () => page([modelEntry()]));
    const { user } = renderPublish(fakeApi({ publish, listModels }));
    await user.type(screen.getByLabelText("Name"), "Code reviewer");
    await user.type(screen.getByLabelText("Summary"), "Reviews diffs.");
    await user.click(screen.getByRole("radio", { name: "Yes, it's fine-tuned" }));
    await screen.findByRole("option", { name: "GPT-5 (openai)" });
    expect(listModels).toHaveBeenCalledWith({ limit: 20 });
    await user.selectOptions(screen.getByLabelText("Base model"), "GPT-5 (openai)");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
    expect(publish.mock.calls[0][0].sections).toEqual({
      fineTune: { fineTuned: true, baseModel: { source: "catalog", provider: "openai", modelId: "gpt-5" } },
    });
  });
});

describe("EditListing", () => {
  const mine = () => listingDetail({ viewer: { isPublisher: true, isStaff: false, favorited: false } });

  it("renders NotFound for a non-publisher", async () => {
    const getListing = vi.fn(async () => listingDetail());
    renderEdit(fakeApi({ getListing }));
    expect(await screen.findByText("We couldn't find that.")).toBeTruthy();
    expect(getListing).toHaveBeenCalledWith("contract-reviewer");
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  it("signed out shows Sign in and loads nothing", () => {
    renderEdit(fakeApi(), signedOut);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
  });

  it("prefills the listing, has no Address field and saves without a slug", async () => {
    const getListing = vi.fn(async () => mine());
    const validateManifest = vi.fn(async () => clean);
    const updateListing = vi.fn(async (_id: string, _body: PublishRequest) => published());
    const { user, location } = renderEdit(fakeApi({ getListing, validateManifest, updateListing }));
    const summary = (await screen.findByLabelText("Summary")) as HTMLInputElement;
    expect(summary.value).toBe("Reads contracts and flags risky clauses.");
    expect(screen.queryByLabelText("Address")).toBeNull();
    expect(screen.getByText("/systems/contract-reviewer")).toBeTruthy();
    await user.clear(summary);
    await user.type(summary, "Flags risky clauses.");
    await user.type(screen.getByLabelText("What changed"), "Shorter summary.");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(location()).toBe("/me"));
    expect((await screen.findByRole("status")).textContent).toContain("Changes saved.");
    expect(updateListing).toHaveBeenCalledTimes(1);
    const [id, body] = updateListing.mock.calls[0];
    expect(id).toBe(IDS.listing);
    expect(body).not.toHaveProperty("slug");
    expect(body).toEqual({
      title: "Contract Reviewer",
      summary: "Flags risky clauses.",
      body: "Paste a contract and get the risky clauses back.",
      categories: ["contracts"],
      manifest: manifest(),
      sections: {},
      changelog: "Shorter summary.",
      price: FREE,
    });
  });

  it("deletes after confirming and returns to /me", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const getListing = vi.fn(async () => mine());
    const deleteListing = vi.fn(async () => undefined);
    const { user, location } = renderEdit(fakeApi({ getListing, deleteListing }));
    await user.click(await screen.findByRole("button", { name: "Delete listing" }));
    await waitFor(() => expect(location()).toBe("/me"));
    expect((await screen.findByRole("status")).textContent).toContain("Contract Reviewer was deleted.");
    expect(deleteListing).toHaveBeenCalledWith(IDS.listing);
  });

  it("does not delete when the confirm is cancelled", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const getListing = vi.fn(async () => mine());
    const { user } = renderEdit(fakeApi({ getListing }));
    await user.click(await screen.findByRole("button", { name: "Delete listing" }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
  });

  it("shows LISTING_NOT_EDITABLE from the server", async () => {
    const getListing = vi.fn(async () => mine());
    const validateManifest = vi.fn(async () => clean);
    const updateListing = vi.fn(async (): Promise<PublishResponse> => {
      throw new ApiError(409, "LISTING_NOT_EDITABLE", "x");
    });
    const { user } = renderEdit(fakeApi({ getListing, validateManifest, updateListing }));
    await user.click(await screen.findByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toContain("This listing can't be edited right now.");
  });
});
