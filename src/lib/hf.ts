const PART = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/;

export function isHFRepoID(s: string | undefined): s is string {
  if (!s || s.includes("..")) return false;
  const parts = s.split("/");
  return parts.length === 2 && parts.every((p) => PART.test(p));
}

export const hfUrl = (repoID: string | undefined): string | null => (isHFRepoID(repoID) ? `https://huggingface.co/${repoID}` : null);
