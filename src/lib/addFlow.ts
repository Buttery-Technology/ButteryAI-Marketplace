import type { ListingSummary } from "@/api/types";

export const ADD_COMING_COPY = "Coming in ButteryAI 1.2.9";
export const DOWNLOAD_URL = "https://www.butteryai.com/download";

const UUID = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;
const MAX_VERSION = 1_000_000;

export type AddTarget = { listingID: string; version: number };

export function addTarget(listing: Pick<ListingSummary, "id" | "currentVersion">): AddTarget | null {
  const { id, currentVersion: version } = listing;
  if (!UUID.test(id) || !Number.isInteger(version) || version < 1 || version > MAX_VERSION) return null;
  return { listingID: id, version };
}

export function addDeepLink(listingID: string, version: number): string {
  return `butteryai://marketplace/add?listing=${encodeURIComponent(listingID)}&version=${version}`;
}

export function openExternal(url: string): void {
  window.location.href = url;
}

export type AddFlowOptions = AddTarget & {
  open(url: string): void;
  onFallback(): void;
  onEnd?(): void;
  win: Window;
  delayMs?: number;
};

export function startAddFlow({ listingID, version, open, onFallback, onEnd, win, delayMs = 1500 }: AddFlowOptions): () => void {
  const doc = win.document;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") cancel();
  };
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    win.removeEventListener("blur", cancel);
    win.removeEventListener("pagehide", cancel);
    doc.removeEventListener("visibilitychange", onVisibility);
    if (!ended) {
      ended = true;
      onEnd?.();
    }
  };
  win.addEventListener("blur", cancel);
  win.addEventListener("pagehide", cancel);
  doc.addEventListener("visibilitychange", onVisibility);
  timer = setTimeout(() => {
    cancel();
    onFallback();
  }, delayMs);
  open(addDeepLink(listingID, version));
  return cancel;
}
