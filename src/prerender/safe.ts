const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const HANDLE = /^[a-z][a-z0-9_]{2,29}$/;
const MODEL_ID = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
const REPO_ID = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

const matches = (re: RegExp, s: unknown): s is string => typeof s === "string" && re.test(s);
const hasDotSegment = (s: string) => s.split("/").some((part) => part === "." || part === "..");

export const isSafeSlug = (s: string): boolean => matches(SLUG, s);

export const isSafeHandle = (s: string): boolean => matches(HANDLE, s);

export const isSafeModelId = (s: string): boolean => matches(MODEL_ID, s) && !hasDotSegment(s);

export const isSafeRepoId = (s: string): boolean => matches(REPO_ID, s) && !hasDotSegment(s);
