import { ApiError } from "./client";

const OUR_SIDE = "Something went wrong on our side. Try again.";

const BY_CODE: Record<string, string> = {
  PROFILE_SUSPENDED: "Your marketplace profile is suspended.",
  NOT_OWNER: "Only the publisher can change this.",
  HF_NOT_FOUND: "We couldn't find that model on Hugging Face. It may be private, renamed or missing.",
  PROFILE_REQUIRED: "Create your marketplace profile first.",
  HANDLE_TAKEN: "That handle is taken. Try another.",
  HANDLE_IMMUTABLE: "Your handle can't be changed once it's set.",
  SLUG_TAKEN: "That address is taken. Try another.",
  ALREADY_REVIEWED: "You've already reviewed this.",
  LIMIT_REACHED: "You've reached a limit for your account.",
  LISTING_NOT_EDITABLE: "This listing can't be edited right now.",
  CONCURRENT_EDIT: "Someone saved a change to this listing at the same moment. Reload and try again.",
  NOT_INSTALLABLE: "This listing can't be added to ButteryAI.",
  LISTING_REMOVED: "This listing was removed.",
  VALIDATION_FAILED: "Some fields need a fix before this can be saved.",
  MANIFEST_REJECTED: "The configuration has fields the marketplace doesn't accept.",
  INVALID_TEXT: "Some text has characters we can't accept.",
  RATE_LIMITED_LOCAL: "Too many requests. Try again in a minute.",
  HF_UNAVAILABLE: "Hugging Face isn't responding. Try again later.",
};

const BY_STATUS: Record<number, string> = {
  0: "We couldn't reach the marketplace. Check your connection and try again.",
  400: "Something in that request wasn't accepted. Check it and try again.",
  401: "Please sign in to continue.",
  403: "You don't have access to that.",
  404: "We couldn't find that.",
  409: "That conflicts with a recent change. Reload and try again.",
  410: "This listing was removed.",
  413: "That's too large to send. Shorten it and try again.",
  422: "Some fields need a fix before this can be saved.",
  429: "Too many requests. Try again in a minute.",
};

export function errorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return "Something went wrong. Try again.";
  if (err.status >= 500 && err.code !== "HF_UNAVAILABLE") return OUR_SIDE;
  if (err.code === "BAD_RESPONSE") return OUR_SIDE;
  if (err.code && BY_CODE[err.code]) return BY_CODE[err.code];
  return BY_STATUS[err.status] ?? "Something went wrong. Try again.";
}
