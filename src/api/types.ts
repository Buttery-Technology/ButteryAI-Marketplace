export type UUID = string;
export type ISODate = string;

export type ListingKind = "system" | "model" | "hfModel";
export type ListingStatus = "draft" | "inReview" | "public" | "hidden" | "removed";
export type ManifestProvider =
  | "anthropic"
  | "openai"
  | "gemini"
  | "xai"
  | "mistral"
  | "deepseek"
  | "verda"
  | "deepinfra"
  | "local";

export type Page<T> = { items: T[]; total: number; offset: number; limit: number; hasMore: boolean };

export type ProfileRef = { handle: string; displayName: string; avatarURL?: string };

export type Profile = ProfileRef & {
  id: UUID;
  bio?: string;
  createdAt: ISODate;
  listingCount: number;
  status?: string;
};

export type Price = { model: "free"; amount: 0; currency: "USD" };

export type ListingCounts = { favorites: number; reviews: number; adds: number };

export type ListingSummary = {
  id: UUID;
  slug?: string;
  kind: ListingKind;
  status: ListingStatus;
  title: string;
  summary: string;
  categories: string[];
  publisher?: ProfileRef;
  price: Price;
  weightsHosting: "none" | "pointer";
  counts: ListingCounts;
  currentVersion: number;
  installable: boolean;
  provider?: string;
  model?: string;
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type ManifestNode = {
  name: string;
  description?: string;
  provider: ManifestProvider;
  model: string;
  systemInstructions?: string;
  features?: string[];
  categories?: string[];
};

export type Manifest = { manifestVersion: 1; nodes: ManifestNode[] };

export type KnowledgeItem = { title: string; description: string; url?: string };
export type ActionItem = { name: string; description: string };
export type EvalItem = { name: string; description: string; result?: string };
export type TrainingSource = { name: string; license?: string; url?: string };

export type BaseModel =
  | { source: "catalog"; provider: string; modelId: string }
  | { source: "hf"; hfRepo: string };

export type FineTuneRelation = "finetune" | "adapter" | "merge" | "quantized";

export type FineTuneWeights = { shared: boolean; hfRepo?: string; sha?: string; license?: string; gated?: boolean };

export type DisplaySections = {
  configuration?: { notes: string };
  knowledge?: KnowledgeItem[];
  actions?: ActionItem[];
  evals?: EvalItem[];
  trainingData?: { description: string; sources: TrainingSource[] };
  fineTune?: {
    fineTuned: boolean;
    baseModel?: BaseModel;
    relation?: FineTuneRelation;
    weights?: FineTuneWeights;
  };
};

export type ListingVersion = {
  number: number;
  manifest?: Manifest;
  sections: DisplaySections;
  changelog: string;
  createdAt: ISODate;
};

export type VersionRef = { number: number; changelog: string; createdAt: ISODate };

export type Review = {
  id: UUID;
  listingID: UUID;
  author: ProfileRef;
  rating?: number;
  whereUsed: string;
  howItWent: string;
  status: string;
  createdAt: ISODate;
  editedAt?: ISODate;
};

export type Comment = {
  id: UUID;
  listingID: UUID;
  parentID?: UUID;
  author: ProfileRef;
  body: string;
  status: string;
  createdAt: ISODate;
  replies?: Comment[];
};

export type Feedback = { id: UUID; listingID: UUID; author: ProfileRef; body: string; createdAt: ISODate };

export type HFInfo = {
  repoID: string;
  url: string;
  sha: string;
  license?: string;
  baseModels: string[];
  relation?: string;
  gated: boolean;
  downloads: number;
  likes: number;
  lastModified?: ISODate;
  fetchedAt: ISODate;
  stale: boolean;
};

export type Viewer = { isPublisher: boolean; isStaff: boolean; favorited: boolean; myReviewID?: UUID };

export type ListingDetail = ListingSummary & {
  body?: string;
  ratingAverage?: number;
  version: ListingVersion;
  versions: VersionRef[];
  reviews?: Page<Review>;
  comments?: Page<Comment>;
  viewer?: Viewer;
  hf?: HFInfo;
};

export type ModelEntry = {
  provider: string;
  modelId: string;
  name: string;
  family?: string;
  tier: string;
  categories: string[];
  contextWindowSize?: number;
  maxOutputTokens?: number;
  querySupport: string[];
  addable: boolean;
  listing: ListingSummary;
};

export type HFLookup = { info: HFInfo; listing: ListingSummary };

export type DroppedField = { path: string; reason: "UNKNOWN" | "NOT_ALLOWED" };

export type RejectedField = { path: string; code: string; message: string };

export type ReportTargetType = "listing" | "review" | "comment" | "profile";
export type ReportReason = "spam" | "abuse" | "illegal" | "copyright" | "malware" | "misleading" | "other";
export type ReportStatus = "open" | "resolved" | "dismissed";

export type Report = {
  id: UUID;
  targetType: ReportTargetType;
  targetID: UUID;
  targetSummary: string;
  reporterUserID: UUID;
  reason: ReportReason;
  note?: string;
  status: ReportStatus;
  resolverUserID?: UUID;
  resolution?: string;
  createdAt: ISODate;
  resolvedAt?: ISODate;
};

export type StaffAction = {
  id: UUID;
  actorUserID: UUID;
  action: string;
  targetType: string;
  targetID: UUID;
  note?: string;
  createdAt: ISODate;
};

export type MeResponse = { profile?: Profile; contentPolicyVersion: string; limits: Record<string, number> };

export type ProfileRequest = {
  handle: string;
  displayName: string;
  avatarURL?: string;
  bio?: string;
  acceptContentPolicy: boolean;
};

export type PublishRequest = {
  slug?: string;
  title: string;
  summary: string;
  body: string;
  categories: string[];
  manifest?: Manifest;
  sections?: DisplaySections;
  changelog?: string;
  price?: Price;
};

export type PublishResponse = { listing: ListingDetail; dropped: DroppedField[] };

export type ImportResponse = { manifest?: Manifest; dropped: DroppedField[]; rejected: RejectedField[] };

export type ReviewRequest = { rating?: number; whereUsed: string; howItWent: string };
export type CommentRequest = { body: string; parentID?: UUID };
export type FeedbackRequest = { body: string };
export type ReportRequest = { targetType: ReportTargetType; targetID: UUID; reason: ReportReason; note?: string };

export type ListingAction = "approve" | "hide" | "remove" | "restore";
export type ContentAction = "hide" | "remove" | "restore";
export type ProfileAction = "suspend" | "unsuspend";
export type ReportAction = "resolve" | "dismiss";
export type StaffActionRequest<A extends string> = { action: A; note?: string };

export type AddResult = { counted: boolean };
export type ReportCreated = { id: UUID };

export type ExportResponse = {
  generatedAt: ISODate;
  truncated: boolean;
  listings: ListingDetail[];
  profiles: { profile: Profile; listingSlugs: string[] }[];
  models: ModelEntry[];
  hfModels: HFLookup[];
};

export type PageQuery = { offset?: number; limit?: number };
export type ListingSort = "newest" | "updated" | "popular" | "favorites";
export type ListingsQuery = PageQuery & {
  q?: string;
  kind?: ListingKind;
  category?: string;
  publisher?: string;
  sort?: ListingSort;
};
export type ModelsQuery = PageQuery & { provider?: string; modelId?: string; q?: string; sort?: "name" | "popular" };
export type StaffListingsQuery = PageQuery & { status?: ListingStatus };
export type StaffReportsQuery = PageQuery & { status?: ReportStatus };
