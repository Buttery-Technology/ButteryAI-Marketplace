import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, type Client } from "@/api/client";
import { errorMessage } from "@/api/errors";
import type { Api } from "@/api/marketplace";
import { config } from "@/lib/config";
import { loadSession, signInUrl, type SessionState } from "./session";

export type SessionError = { during: "load" | "signOut"; message: string };

export type Session = SessionState & {
  isStaff: boolean;
  error?: SessionError;
  signIn(returnTo?: string): void;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function StaticSessionProvider({ value, children }: { value: Session; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function SessionProvider({ client, api, children }: { client: Client; api: Api; children: ReactNode }) {
  const [current, setCurrent] = useState<{ state: SessionState; error?: SessionError }>({ state: { status: "loading" } });
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const next = await loadSession({ client, api });
      if (mine === generation.current) setCurrent({ state: next });
    } catch (err) {
      if (mine !== generation.current) return;
      const error: SessionError = { during: "load", message: errorMessage(err) };
      setCurrent((prev) => (prev.state.status === "loading" ? { state: { status: "signedOut" }, error } : prev));
    }
  }, [client, api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback((returnTo?: string) => {
    window.location.href = signInUrl(config.webOrigin, returnTo ?? window.location.href);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await client.send("POST", "/sso/logout");
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        const error: SessionError = { during: "signOut", message: errorMessage(err) };
        setCurrent((prev) => ({ ...prev, error }));
        return;
      }
    }
    ++generation.current;
    setCurrent({ state: { status: "signedOut" } });
  }, [client]);

  const value = useMemo<Session>(() => {
    const { state, error } = current;
    return {
      ...state,
      isStaff: state.status === "signedIn" && state.isStaff,
      ...(error ? { error } : {}),
      signIn,
      signOut,
      refresh,
    };
  }, [current, signIn, signOut, refresh]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
}
