import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Client } from "@/api/client";
import type { Api } from "@/api/marketplace";
import { config } from "@/lib/config";
import { loadSession, signInUrl, type SessionState } from "./session";

export type Session = SessionState & {
  isStaff: boolean;
  signIn(returnTo?: string): void;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function StaticSessionProvider({ value, children }: { value: Session; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function SessionProvider({ client, api, children }: { client: Client; api: Api; children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++generation.current;
    const next = await loadSession({ client, api });
    if (mine === generation.current) setState(next);
  }, [client, api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback((returnTo?: string) => {
    window.location.href = signInUrl(config.webOrigin, returnTo ?? window.location.href);
  }, []);

  const signOut = useCallback(async () => {
    await client.send("POST", "/sso/logout").catch(() => undefined);
    await refresh();
  }, [client, refresh]);

  const value = useMemo<Session>(
    () => ({ ...state, isStaff: state.status === "signedIn" && state.isStaff, signIn, signOut, refresh }),
    [state, signIn, signOut, refresh],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
}
