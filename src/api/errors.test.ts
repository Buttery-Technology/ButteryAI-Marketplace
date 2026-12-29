import { expect, it } from "vitest";
import { ApiError } from "./client";
import { errorMessage } from "./errors";

const e = (status: number, code?: string) => new ApiError(status, code, "raw server text");
it.each([
  [e(0), /reach/i], [e(401), /sign in/i], [e(403, "PROFILE_SUSPENDED"), /suspended/i], [e(403, "NOT_OWNER"), /publisher/i],
  [e(404), /find/i], [e(404, "HF_NOT_FOUND"), /hugging face/i], [e(409, "PROFILE_REQUIRED"), /profile/i],
  [e(409, "HANDLE_TAKEN"), /taken/i], [e(409, "HANDLE_IMMUTABLE"), /changed/i], [e(409, "SLUG_TAKEN"), /taken/i],
  [e(409, "ALREADY_REVIEWED"), /already/i], [e(409, "LIMIT_REACHED"), /limit/i], [e(409, "LISTING_NOT_EDITABLE"), /edited/i],
  [e(409, "NOT_INSTALLABLE"), /added/i], [e(410, "LISTING_REMOVED"), /removed/i], [e(413), /large/i],
  [e(422, "VALIDATION_FAILED"), /fix/i], [e(422, "MANIFEST_REJECTED"), /configuration/i], [e(400, "INVALID_TEXT"), /text/i],
  [e(429), /minute/i], [e(429, "RATE_LIMITED_LOCAL"), /minute/i], [e(502, "HF_UNAVAILABLE"), /hugging face/i], [e(503), /our side/i],
])("%#", (err, re) => expect(errorMessage(err)).toMatch(re));
it("never shows server text or non-API errors verbatim", () => {
  expect(errorMessage(e(500))).not.toContain("raw server text");
  expect(errorMessage(new Error("boom"))).not.toContain("boom");
});
it("maps status first: a 5xx with a non-Hugging Face code is our side", () => {
  expect(errorMessage(e(500, "VALIDATION_FAILED"))).toMatch(/our side/i);
  expect(errorMessage(e(503, "SLUG_TAKEN"))).toMatch(/our side/i);
  expect(errorMessage(e(503, "HF_UNAVAILABLE"))).toMatch(/hugging face/i);
});
