import type { DisplaySections, ListingDetail } from "@/api/types";
import { listingDetail, listingVersion, T0 } from "@/test/fixtures";

export const FULL_SECTIONS: DisplaySections = {
  configuration: { notes: "Use with **vendor** contracts." },
  knowledge: [{ title: "Style guide", description: "House style.", url: "https://example.com/style" }],
  actions: [{ name: "Open ticket", description: "Files a ticket." }],
  evals: [{ name: "Regression set", description: "Fifty contracts.", result: "Flags 48 of 50." }],
  trainingData: { description: "Public contracts.", sources: [{ name: "EDGAR", license: "public", url: "https://sec.gov" }] },
  fineTune: {
    fineTuned: true,
    baseModel: { source: "hf", hfRepo: "meta-llama/Llama-3.1-8B" },
    relation: "adapter",
    weights: {
      shared: true,
      hfRepo: "acme/contract-lora",
      sha: "d04e592bb4f6aa9cfee91e2e20afa771667e1d4b",
      license: "apache-2.0",
      gated: true,
    },
  },
};

export const fullDetail = (over: Partial<ListingDetail> = {}): ListingDetail =>
  listingDetail({
    currentVersion: 2,
    version: listingVersion({ number: 2, sections: FULL_SECTIONS }),
    versions: [
      { number: 2, changelog: "Adds evals.", createdAt: "2026-12-24T12:00:00Z" },
      { number: 1, changelog: "First version.", createdAt: T0 },
    ],
    ...over,
  });

export const bareDetail = (over: Partial<ListingDetail> = {}): ListingDetail =>
  listingDetail({ body: "", version: listingVersion({ manifest: undefined, sections: {} }), installable: false, ...over });
