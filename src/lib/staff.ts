import type { Report, ReportTargetType } from "@/api/types";
import { parseAtHandle } from "@/lib/routes";

export type StaffTarget = ReportTargetType;

const LISTING = new Map([
  ["inReview", ["approve", "hide", "remove"]],
  ["public", ["hide", "remove"]],
  ["hidden", ["restore", "remove"]],
  ["removed", ["restore"]],
]);

const CONTENT = new Map([
  ["public", ["hide", "remove"]],
  ["hidden", ["restore", "remove"]],
  ["removed", ["restore"]],
]);

export function allowedActions(targetType: StaffTarget, status: string | undefined): string[] {
  if (targetType === "profile") {
    if (status === undefined) return ["suspend", "unsuspend"];
    return status === "suspended" ? ["unsuspend"] : ["suspend"];
  }
  if (status === undefined) return targetType === "listing" ? ["hide", "remove"] : ["hide", "remove", "restore"];
  const table = targetType === "listing" ? LISTING : CONTENT;
  return [...(table.get(status) ?? [])];
}

export const ACTION_LABELS: Record<string, string> = {
  approve: "Approve",
  hide: "Hide",
  remove: "Remove",
  restore: "Restore",
  suspend: "Suspend",
  unsuspend: "Unsuspend",
  resolve: "Resolve",
  dismiss: "Dismiss",
};

const PAST: Record<string, string> = {
  approve: "approved",
  hide: "hidden",
  remove: "removed",
  restore: "restored",
  suspend: "suspended",
  unsuspend: "unsuspended",
};

export const TARGET_LABELS: Record<StaffTarget, string> = {
  listing: "Listing",
  review: "Review",
  comment: "Comment",
  profile: "Profile",
};

export const REASON_LABELS: Record<string, string> = {
  spam: "Spam",
  abuse: "Abuse",
  illegal: "Illegal content",
  copyright: "Copyright",
  malware: "Malware",
  misleading: "Misleading",
  other: "Other",
};

export const doneText = (targetType: StaffTarget, action: string) =>
  `${TARGET_LABELS[targetType]} ${PAST[action] ?? action}.`;

export function confirmText(targetType: StaffTarget, action: string, handle?: string): string | null {
  if (action === "remove") return `Remove this ${targetType}? It comes off the marketplace until someone restores it.`;
  if (action === "suspend") return `Suspend ${handle ? `@${handle}` : "this profile"}? Their listings and posts leave the marketplace, and they can't publish or post.`;
  return null;
}

export const reportHandle = (r: Report): string | null =>
  r.targetType === "profile" ? parseAtHandle(`@${r.targetSummary}`) : null;

export const STAFF_QUEUE_EVENT = "marketplace:staff-queue";

export const notifyStaffQueueChanged = () => window.dispatchEvent(new Event(STAFF_QUEUE_EVENT));

export const formatWhen = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
};
