import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { modelEntry, listingSummary, profileRef } from "@/test/fixtures";
import { renderWithApp } from "@/test/render";
import { ListingTile } from "./ListingTile";

describe("ListingTile", () => {
  it("shows the title, summary, publisher handle, first category and Free, linked to the system page", () => {
    renderWithApp(
      <ListingTile
        listing={listingSummary({
          title: "Contract Reviewer",
          summary: "Reads contracts and flags risky clauses.",
          categories: ["contracts", "research"],
          publisher: profileRef({ handle: "kim_1", displayName: "Kim" }),
        })}
      />,
    );
    const link = screen.getByRole("link", { name: /Contract Reviewer/ });
    expect(link.getAttribute("href")).toBe("/systems/contract-reviewer");
    expect(screen.getByText("Contract Reviewer")).toBeTruthy();
    expect(screen.getByText("Reads contracts and flags risky clauses.")).toBeTruthy();
    expect(screen.getByText(/@kim_1/)).toBeTruthy();
    expect(screen.getByText(/Contracts/)).toBeTruthy();
    expect(screen.queryByText(/Research/)).toBeNull();
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("renders no scores, ratings or counts", () => {
    const { container } = renderWithApp(
      <ListingTile listing={listingSummary({ counts: { favorites: 4821, reviews: 377, adds: 9042 } })} />,
    );
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/score|rating/i);
    expect(text).not.toMatch(/4821|377|9042/);
    expect(text).not.toMatch(/\d/);
  });

  it("renders a listing without a publisher", () => {
    renderWithApp(<ListingTile listing={listingSummary({ publisher: undefined })} />);
    expect(screen.getByText("Contract Reviewer")).toBeTruthy();
    expect(screen.queryByText(/@/)).toBeNull();
  });

  it("links a model listing to its model page", () => {
    renderWithApp(<ListingTile listing={modelEntry().listing} />);
    expect(screen.getByRole("link", { name: /GPT-5/ }).getAttribute("href")).toBe("/models/openai/gpt-5");
  });

  it("does not call a catalog model Free, since running one spends credits", () => {
    renderWithApp(<ListingTile listing={modelEntry().listing} />);
    expect(screen.queryByText("Free")).toBeNull();
  });

  it("links a Hugging Face listing, which has no model, to its repository page", () => {
    const hf = listingSummary({ kind: "hfModel", slug: undefined, publisher: undefined, model: undefined, title: "meta-llama/Llama-3.1-8B" });
    renderWithApp(<ListingTile listing={hf} />);
    expect(screen.getByRole("link", { name: /meta-llama\/Llama-3.1-8B/ }).getAttribute("href")).toBe("/models/hf/meta-llama/Llama-3.1-8B");
  });

  it("copes with a listing that has no categories or summary", () => {
    renderWithApp(<ListingTile listing={listingSummary({ categories: [], summary: "" })} />);
    expect(screen.getByText("Contract Reviewer")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
  });
});
