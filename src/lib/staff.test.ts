import { describe, expect, it, vi } from "vitest";
import { report } from "@/test/fixtures";
import { allowedActions, confirmText, notifyStaffQueueChanged, reportHandle, STAFF_QUEUE_EVENT } from "./staff";

describe("allowedActions", () => {
  it.each([
    ["inReview", ["approve", "hide", "remove"]],
    ["public", ["hide", "remove"]],
    ["hidden", ["restore", "remove"]],
    ["removed", ["restore"]],
  ])("listing %s", (status, actions) => {
    expect(allowedActions("listing", status)).toEqual(actions);
  });

  it.each(["review", "comment"] as const)("%s statuses", (type) => {
    expect(allowedActions(type, "public")).toEqual(["hide", "remove"]);
    expect(allowedActions(type, "hidden")).toEqual(["restore", "remove"]);
    expect(allowedActions(type, "removed")).toEqual(["restore"]);
  });

  it("profile", () => {
    expect(allowedActions("profile", "suspended")).toEqual(["unsuspend"]);
    expect(allowedActions("profile", "active")).toEqual(["suspend"]);
  });

  it("unknown status returns []", () => {
    expect(allowedActions("listing", "draft")).toEqual([]);
    expect(allowedActions("listing", "bogus")).toEqual([]);
    expect(allowedActions("review", "inReview")).toEqual([]);
    expect(allowedActions("comment", "bogus")).toEqual([]);
  });

  it("an unknown target status, as on a report, offers each action and its inverse", () => {
    expect(allowedActions("listing", undefined)).toEqual(["hide", "remove"]);
    expect(allowedActions("review", undefined)).toEqual(["hide", "remove", "restore"]);
    expect(allowedActions("comment", undefined)).toEqual(["hide", "remove", "restore"]);
    expect(allowedActions("profile", undefined)).toEqual(["suspend", "unsuspend"]);
  });
});

describe("reportHandle", () => {
  it("reads the handle from a profile report's summary", () => {
    expect(reportHandle(report({ targetType: "profile", targetSummary: "kim_1" }))).toBe("kim_1");
  });

  it("returns null when the summary isn't a handle or the target isn't a profile", () => {
    expect(reportHandle(report({ targetType: "profile", targetSummary: "" }))).toBeNull();
    expect(reportHandle(report({ targetType: "profile", targetSummary: "Kim Lee" }))).toBeNull();
    expect(reportHandle(report({ targetType: "profile", targetSummary: "kim/../x" }))).toBeNull();
    expect(reportHandle(report({ targetType: "listing", targetSummary: "kim_1" }))).toBeNull();
  });
});

describe("confirmText", () => {
  it("asks before remove and suspend only", () => {
    expect(confirmText("listing", "remove")).toMatch(/^Remove this listing\?/);
    expect(confirmText("comment", "remove")).toMatch(/^Remove this comment\?/);
    expect(confirmText("profile", "suspend", "kim_1")).toMatch(/^Suspend @kim_1\?/);
    for (const action of ["approve", "hide", "restore", "unsuspend", "resolve", "dismiss"]) {
      expect(confirmText("listing", action)).toBeNull();
    }
  });
});

describe("notifyStaffQueueChanged", () => {
  it("dispatches the staff queue event on window", () => {
    const seen = vi.fn();
    window.addEventListener(STAFF_QUEUE_EVENT, seen);
    notifyStaffQueueChanged();
    window.removeEventListener(STAFF_QUEUE_EVENT, seen);
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
