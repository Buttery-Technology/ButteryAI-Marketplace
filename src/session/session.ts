import type { Client } from "@/api/client";
import type { Api } from "@/api/marketplace";
import type { Profile } from "@/api/types";

export type SessionUser = { id: string; isStaff: boolean };

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut" }
  | {
      status: "signedIn";
      userID: string;
      isStaff: boolean;
      profile?: Profile;
      contentPolicyVersion: string;
      limits: Record<string, number>;
    };

const STAFF_LEVELS = new Set(["admin", "super"]);

export function parseSessionUser(raw: unknown): SessionUser | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, systemAccessLevel } = raw as { id?: unknown; systemAccessLevel?: unknown };
  if (typeof id !== "string" || id === "") return null;
  return { id, isStaff: typeof systemAccessLevel === "string" && STAFF_LEVELS.has(systemAccessLevel) };
}

export function signInUrl(webOrigin: string, returnTo: string): string {
  return `${webOrigin}/login?next=${encodeURIComponent(returnTo)}`;
}

const SIGNED_OUT: SessionState = { status: "signedOut" };

export async function loadSession({ client, api }: { client: Pick<Client, "get">; api: Pick<Api, "me"> }): Promise<SessionState> {
  let user: SessionUser | null;
  try {
    user = parseSessionUser(await client.get<unknown>("/users/me"));
  } catch {
    return SIGNED_OUT;
  }
  if (!user) return SIGNED_OUT;
  try {
    const me = await api.me();
    return {
      status: "signedIn",
      userID: user.id,
      isStaff: user.isStaff,
      ...(me.profile ? { profile: me.profile } : {}),
      contentPolicyVersion: me.contentPolicyVersion,
      limits: me.limits ?? {},
    };
  } catch {
    return SIGNED_OUT;
  }
}
