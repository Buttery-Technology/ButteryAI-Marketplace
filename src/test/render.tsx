import { render, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { vi } from "vitest";
import { ApiProvider } from "@/api/context";
import type { Api } from "@/api/marketplace";
import type { SessionState } from "@/session/session";
import { StaticSessionProvider, type Session } from "@/session/SessionContext";
import { fakeApi } from "./fakeApi";

type SignedIn = Extract<SessionState, { status: "signedIn" }>;
export type SessionOverrides = SessionState & Partial<Pick<Session, "signIn" | "signOut" | "refresh" | "error">>;

export const signedOut: SessionState = { status: "signedOut" };

export function signedIn(over: Partial<Omit<SignedIn, "status">> = {}): SignedIn {
  return {
    status: "signedIn",
    userID: "00000000-0000-0000-0000-0000000000A1",
    isStaff: false,
    contentPolicyVersion: "2026-12-22",
    limits: {
      listings: 20,
      versions: 50,
      favorites: 500,
      reviewsPerDay: 20,
      commentsPerDay: 50,
      reportsPerDay: 20,
      manifestBytes: 65536,
      sectionsBytes: 65536,
    },
    ...over,
  };
}

export function makeSession(state: SessionOverrides = signedOut): Session {
  return {
    signIn: vi.fn(),
    signOut: vi.fn(async () => {}),
    refresh: vi.fn(async () => {}),
    ...state,
    isStaff: state.status === "signedIn" && state.isStaff,
  } as Session;
}

type Options = {
  api?: Api;
  session?: SessionOverrides;
  route?: string;
  path?: string;
};

export type AppRender = RenderResult & {
  api: Api;
  session: Session;
  user: ReturnType<typeof userEvent.setup>;
  location(): string;
};

export function renderWithApp(ui: ReactElement, { api = fakeApi(), session, route = "/", path }: Options = {}): AppRender {
  const value = makeSession(session);
  const current = { href: route };
  function LocationProbe() {
    const loc = useLocation();
    current.href = `${loc.pathname}${loc.search}${loc.hash}`;
    return null;
  }
  const user = userEvent.setup();
  const result = render(
    <MemoryRouter initialEntries={[route]}>
      <ApiProvider api={api}>
        <StaticSessionProvider value={value}>
          <LocationProbe />
          {path ? (
            <Routes>
              <Route path={path} element={ui} />
              <Route path="*" element={null} />
            </Routes>
          ) : (
            ui
          )}
        </StaticSessionProvider>
      </ApiProvider>
    </MemoryRouter>,
  );
  return Object.assign(result, { api, session: value, user, location: () => current.href });
}
