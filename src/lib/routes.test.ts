import { describe, expect, it } from "vitest";
import { listingSummary } from "@/test/fixtures";
import { editSystemPath, hfPath, listingPath, modelPath, parseAtHandle, profilePath, systemPath } from "./routes";

describe("paths", () => {
  it("encodes each segment", () => {
    expect(systemPath("a b")).toBe("/systems/a%20b");
    expect(editSystemPath("a b")).toBe("/systems/a%20b/edit");
    expect(modelPath("openai", "gpt-5.1")).toBe("/models/openai/gpt-5.1");
    expect(modelPath("deepinfra", "org/model:1")).toBe("/models/deepinfra/org/model%3A1");
    expect(hfPath("meta-llama/Llama-3.1-8B")).toBe("/models/hf/meta-llama/Llama-3.1-8B");
    expect(profilePath("kim_1")).toBe("/@kim_1");
  });
});

describe("parseAtHandle", () => {
  it("accepts a valid handle", () => expect(parseAtHandle("@kim_1")).toBe("kim_1"));
  it.each(["kim", "@Kim", "@k", "@a b", "@x/y", `@${"a".repeat(31)}`, "@", "@1abc"])("rejects %s", (seg) =>
    expect(parseAtHandle(seg)).toBeNull(),
  );
  it("accepts 30 characters", () => expect(parseAtHandle(`@${"a".repeat(30)}`)).toBe("a".repeat(30)));
});

describe("listingPath", () => {
  it.each([
    ["system with slug", listingSummary({ kind: "system", slug: "contract-reviewer" }), "/systems/contract-reviewer"],
    ["system without slug", listingSummary({ kind: "system", slug: undefined, id: "ID1" }), "/systems/ID1"],
    ["model", listingSummary({ kind: "model", slug: undefined, provider: "deepinfra", model: "org/model:1" }), "/models/deepinfra/org/model%3A1"],
    ["model missing provider", listingSummary({ kind: "model", slug: undefined, id: "ID2", provider: undefined, model: "x" }), "/systems/ID2"],
    ["hfModel", listingSummary({ kind: "hfModel", slug: undefined, model: "meta-llama/Llama-3.1-8B" }), "/models/hf/meta-llama/Llama-3.1-8B"],
    ["hfModel fallback", listingSummary({ kind: "hfModel", slug: undefined, id: "ID3", model: "not a repo" }), "/systems/ID3"],
    ["hfModel no model, title not a repo", listingSummary({ kind: "hfModel", slug: undefined, id: "ID4", model: undefined }), "/systems/ID4"],
    [
      "hfModel with no model, titled by repo id",
      listingSummary({ kind: "hfModel", slug: undefined, id: "ID5", model: undefined, title: "meta-llama/Llama-3.1-8B" }),
      "/models/hf/meta-llama/Llama-3.1-8B",
    ],
  ])("%s", (_name, listing, path) => expect(listingPath(listing)).toBe(path));
});
