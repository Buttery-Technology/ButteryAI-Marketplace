import type {
  Comment,
  HFInfo,
  ListingDetail,
  ListingSummary,
  ListingVersion,
  Manifest,
  ModelEntry,
  Page,
  Profile,
  ProfileRef,
  Report,
  Review,
} from "@/api/types";

export const IDS = {
  listing: "6F9619FF-8B86-D011-B42D-00C04FC964FF",
  listing2: "7A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D",
  review: "1B4E28BA-2FA1-11D2-883F-0016D3CCA427",
  comment: "2C5F39CB-3AB2-42E3-994A-1127E4DDB538",
  profile: "3D6A4ADC-4BC3-43F4-AA5B-2238F5EEC649",
  report: "4E7B5BED-5CD4-44A5-BB6C-3349A6FFD75A",
  user: "00000000-0000-0000-0000-0000000000A1",
};

export const T0 = "2026-12-22T12:00:00Z";

export const page = <T,>(items: T[], over: Partial<Page<T>> = {}): Page<T> => ({
  items,
  total: items.length,
  offset: 0,
  limit: Math.max(items.length, 20),
  hasMore: false,
  ...over,
});

export const profileRef = (over: Partial<ProfileRef> = {}): ProfileRef => ({
  handle: "buttery_team",
  displayName: "Buttery Team",
  ...over,
});

export const profile = (over: Partial<Profile> = {}): Profile => ({
  id: IDS.profile,
  handle: "buttery_team",
  displayName: "Buttery Team",
  bio: "We build ButteryAI.",
  createdAt: T0,
  listingCount: 1,
  ...over,
});

export const manifest = (over: Partial<Manifest> = {}): Manifest => ({
  manifestVersion: 1,
  nodes: [
    {
      name: "Contract Reviewer",
      description: "Reads contracts and flags risky clauses.",
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      systemInstructions: "Review the contract and list risky clauses.",
      features: ["text"],
      categories: ["contracts"],
    },
  ],
  ...over,
});

export const listingSummary = (over: Partial<ListingSummary> = {}): ListingSummary => ({
  id: IDS.listing,
  slug: "contract-reviewer",
  kind: "system",
  status: "public",
  title: "Contract Reviewer",
  summary: "Reads contracts and flags risky clauses.",
  categories: ["contracts"],
  publisher: profileRef(),
  price: { model: "free", amount: 0, currency: "USD" },
  weightsHosting: "none",
  counts: { favorites: 3, reviews: 1, adds: 7 },
  currentVersion: 1,
  installable: true,
  createdAt: T0,
  updatedAt: T0,
  ...over,
});

export const listingVersion = (over: Partial<ListingVersion> = {}): ListingVersion => ({
  number: 1,
  manifest: manifest(),
  sections: {},
  changelog: "First version.",
  createdAt: T0,
  ...over,
});

export const review = (over: Partial<Review> = {}): Review => ({
  id: IDS.review,
  listingID: IDS.listing,
  author: profileRef({ handle: "kim_1", displayName: "Kim" }),
  rating: 4,
  whereUsed: "Vendor contracts",
  howItWent: "Caught two auto-renewal clauses.",
  status: "public",
  createdAt: T0,
  ...over,
});

export const comment = (over: Partial<Comment> = {}): Comment => ({
  id: IDS.comment,
  listingID: IDS.listing,
  author: profileRef({ handle: "kim_1", displayName: "Kim" }),
  body: "Does it handle NDAs?",
  status: "public",
  createdAt: T0,
  replies: [],
  ...over,
});

export const listingDetail = (over: Partial<ListingDetail> = {}): ListingDetail => ({
  ...listingSummary(),
  body: "Paste a contract and get the risky clauses back.",
  version: listingVersion(),
  versions: [{ number: 1, changelog: "First version.", createdAt: T0 }],
  reviews: page([review()]),
  comments: page([comment()]),
  viewer: { isPublisher: false, isStaff: false, favorited: false },
  ...over,
});

export const hfInfo = (over: Partial<HFInfo> = {}): HFInfo => ({
  repoID: "meta-llama/Llama-3.1-8B",
  url: "https://huggingface.co/meta-llama/Llama-3.1-8B",
  sha: "d04e592bb4f6aa9cfee91e2e20afa771667e1d4b",
  license: "llama3.1",
  baseModels: [],
  gated: true,
  downloads: 1000,
  likes: 50,
  fetchedAt: T0,
  stale: false,
  ...over,
});

export const modelEntry = (over: Partial<ModelEntry> = {}): ModelEntry => ({
  provider: "openai",
  modelId: "gpt-5",
  name: "GPT-5",
  family: "gpt",
  tier: "frontier",
  categories: ["coding"],
  contextWindowSize: 400000,
  querySupport: ["text"],
  addable: true,
  listing: listingSummary({
    id: IDS.listing2,
    slug: undefined,
    kind: "model",
    title: "GPT-5",
    summary: "OpenAI GPT-5",
    publisher: undefined,
    provider: "openai",
    model: "gpt-5",
  }),
  ...over,
});

export const report = (over: Partial<Report> = {}): Report => ({
  id: IDS.report,
  targetType: "listing",
  targetID: IDS.listing,
  targetSummary: "Contract Reviewer",
  reporterUserID: IDS.user,
  reason: "spam",
  note: "Looks like spam.",
  status: "open",
  createdAt: T0,
  ...over,
});
