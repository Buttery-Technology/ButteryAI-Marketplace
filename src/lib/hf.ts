const REPO = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

export const isHFRepoID = (s: string): boolean => REPO.test(s) && !s.includes("..") && !s.split("/").includes(".");

export const hfUrl = (repoID: string): string | null => (isHFRepoID(repoID) ? `https://huggingface.co/${repoID}` : null);
