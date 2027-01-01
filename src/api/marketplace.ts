import type { Client } from "./client";
import type {
  AddResult,
  Comment,
  CommentRequest,
  ContentAction,
  ExportResponse,
  Feedback,
  FeedbackRequest,
  HFLookup,
  ImportResponse,
  ListingAction,
  ListingDetail,
  ListingsQuery,
  ListingSummary,
  ListingVersion,
  Manifest,
  MeResponse,
  ModelEntry,
  ModelsQuery,
  Page,
  PageQuery,
  Profile,
  ProfileAction,
  ProfileRequest,
  PublishRequest,
  PublishResponse,
  Report,
  ReportAction,
  ReportCreated,
  ReportRequest,
  Review,
  ReviewRequest,
  StaffAction,
  StaffActionRequest,
  StaffListingsQuery,
  StaffReportsQuery,
} from "./types";

const seg = encodeURIComponent;
const M = "/marketplace";

export function makeApi(client: Client) {
  const { get, send } = client;
  return {
    listListings: (q?: ListingsQuery) => get<Page<ListingSummary>>(`${M}/listings`, q),
    getListing: (idOrSlug: string) => get<ListingDetail>(`${M}/listings/${seg(idOrSlug)}`),
    getVersion: (id: string, n: number) => get<ListingVersion>(`${M}/listings/${seg(id)}/versions/${n}`),
    listReviews: (id: string, q?: PageQuery) => get<Page<Review>>(`${M}/listings/${seg(id)}/reviews`, q),
    listComments: (id: string, q?: PageQuery) => get<Page<Comment>>(`${M}/listings/${seg(id)}/comments`, q),
    getProfile: (handle: string) => get<Profile>(`${M}/profiles/${seg(handle)}`),
    listProfileReviews: (handle: string, q?: PageQuery) => get<Page<Review>>(`${M}/profiles/${seg(handle)}/reviews`, q),
    listModels: (q?: ModelsQuery) => get<Page<ModelEntry>>(`${M}/models`, q),
    getHF: (owner: string, repo: string) => get<HFLookup>(`${M}/hf/${seg(owner)}/${seg(repo)}`),
    exportAll: () => get<ExportResponse>(`${M}/export`),
    getManifest: (id: string, n: number) => get<Manifest>(`${M}/manifest/${seg(id)}/${n}`),
    me: () => get<MeResponse>(`${M}/me`),
    putProfile: (body: ProfileRequest) => send<Profile>("PUT", `${M}/profile`, body),
    myListings: (q?: PageQuery) => get<Page<ListingSummary>>(`${M}/me/listings`, q),
    myFavorites: (q?: PageQuery) => get<Page<ListingSummary>>(`${M}/me/favorites`, q),
    myReviews: (q?: PageQuery) => get<Page<Review>>(`${M}/me/reviews`, q),
    validateManifest: (manifest: unknown) => send<ImportResponse>("POST", `${M}/manifest/validate`, { manifest }),
    importNode: (node: unknown) => send<ImportResponse>("POST", `${M}/manifest/import`, { node }),
    publish: (body: PublishRequest) => send<PublishResponse>("POST", `${M}/listings`, body),
    updateListing: (id: string, body: PublishRequest) => send<PublishResponse>("PUT", `${M}/listings/${seg(id)}`, body),
    deleteListing: (id: string) => send<void>("DELETE", `${M}/listings/${seg(id)}`),
    postReview: (id: string, body: ReviewRequest) => send<Review>("POST", `${M}/listings/${seg(id)}/reviews`, body),
    putReview: (id: string, body: ReviewRequest) => send<Review>("PUT", `${M}/reviews/${seg(id)}`, body),
    deleteReview: (id: string) => send<void>("DELETE", `${M}/reviews/${seg(id)}`),
    postComment: (id: string, body: CommentRequest) => send<Comment>("POST", `${M}/listings/${seg(id)}/comments`, body),
    deleteComment: (id: string) => send<void>("DELETE", `${M}/comments/${seg(id)}`),
    favorite: (id: string) => send<void>("PUT", `${M}/listings/${seg(id)}/favorite`),
    unfavorite: (id: string) => send<void>("DELETE", `${M}/listings/${seg(id)}/favorite`),
    postFeedback: (id: string, body: FeedbackRequest) => send<Feedback>("POST", `${M}/listings/${seg(id)}/feedback`, body),
    getFeedback: (id: string, q?: PageQuery) => get<Page<Feedback>>(`${M}/listings/${seg(id)}/feedback`, q),
    report: (body: ReportRequest) => send<ReportCreated>("POST", `${M}/reports`, body),
    recordAdd: (id: string, version: number) => send<AddResult>("POST", `${M}/listings/${seg(id)}/adds`, { version }),
    staffListings: (q?: StaffListingsQuery) => get<Page<ListingSummary>>(`${M}/staff/listings`, q),
    staffReports: (q?: StaffReportsQuery) => get<Page<Report>>(`${M}/staff/reports`, q),
    staffActions: (q?: PageQuery) => get<Page<StaffAction>>(`${M}/staff/actions`, q),
    actOnListing: (id: string, body: StaffActionRequest<ListingAction>) =>
      send<ListingSummary>("POST", `${M}/staff/listings/${seg(id)}/actions`, body),
    actOnReview: (id: string, body: StaffActionRequest<ContentAction>) =>
      send<Review>("POST", `${M}/staff/reviews/${seg(id)}/actions`, body),
    actOnComment: (id: string, body: StaffActionRequest<ContentAction>) =>
      send<Comment>("POST", `${M}/staff/comments/${seg(id)}/actions`, body),
    actOnProfile: (handle: string, body: StaffActionRequest<ProfileAction>) =>
      send<Profile>("POST", `${M}/staff/profiles/${seg(handle)}/actions`, body),
    actOnReport: (id: string, body: StaffActionRequest<ReportAction>) =>
      send<Report>("POST", `${M}/staff/reports/${seg(id)}/actions`, body),
  };
}

export type Api = ReturnType<typeof makeApi>;
