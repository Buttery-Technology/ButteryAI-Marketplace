import { describe, expect, it, vi } from "vitest";
import { loadSession, parseSessionUser, signInUrl } from "./session";

describe("parseSessionUser", () => {
  it("keeps only id and staff, never the email", () => {
    const u = parseSessionUser({ id: "U1", email: "a@b.c", name: "N", systemAccessLevel: "admin" });
    expect(u).toEqual({ id: "U1", isStaff: true });
    expect(JSON.stringify(u)).not.toContain("@");
  });
  it.each([["super", true], ["admin", true], ["user", false], [undefined, false], ["ADMIN", false]])("level %s", (level, staff) => {
    expect(parseSessionUser({ id: "U", systemAccessLevel: level })?.isStaff).toBe(staff);
  });
  it.each([null, undefined, 3, {}, { id: 5 }])("rejects %j", (raw) => expect(parseSessionUser(raw)).toBeNull());
});

describe("signInUrl", () => {
  it("sends the whole return URL as one encoded next param", () => {
    expect(signInUrl("https://www.butteryai.com", "https://marketplace.butteryai.com/systems/a?b=1&c=2#r")).toBe(
      "https://www.butteryai.com/login?next=https%3A%2F%2Fmarketplace.butteryai.com%2Fsystems%2Fa%3Fb%3D1%26c%3D2%23r");
  });
});

describe("loadSession", () => {
  const api = (me: unknown) => ({ me: vi.fn(async () => me) }) as never;
  it("is signed out when /users/me is 401", async () => {
    const client = { get: vi.fn(async () => { throw Object.assign(new Error("x"), { status: 401 }); }) } as never;
    expect(await loadSession({ client, api: api({}) })).toEqual({ status: "signedOut" });
  });
  it("is signed in with the profile and limits, staff from users/me", async () => {
    const client = { get: vi.fn(async () => ({ id: "U1", email: "a@b.c", systemAccessLevel: "super" })) } as never;
    const s = await loadSession({ client, api: api({ profile: { handle: "kim" }, contentPolicyVersion: "2026-12-22", limits: { listings: 20 } }) });
    expect(s).toMatchObject({ status: "signedIn", userID: "U1", isStaff: true, profile: { handle: "kim" }, contentPolicyVersion: "2026-12-22" });
    expect(JSON.stringify(s)).not.toContain("a@b.c");
  });
  it("treats a failed marketplace /me as signed out", async () => {
    const client = { get: vi.fn(async () => ({ id: "U1", systemAccessLevel: "user" })) } as never;
    const failing = { me: vi.fn(async () => { throw new Error("x"); }) } as never;
    expect(await loadSession({ client, api: failing })).toEqual({ status: "signedOut" });
  });
});
