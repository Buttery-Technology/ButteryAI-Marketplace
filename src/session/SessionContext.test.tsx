import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/api/client";
import { makeApi } from "@/api/marketplace";
import { config } from "@/lib/config";
import { signInUrl } from "./session";
import { SessionProvider, useSession, type Session } from "./SessionContext";

type Call = { url: string; init: RequestInit };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup() {
  const calls: Call[] = [];
  let signedIn = true;
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    if (url.endsWith("/sso/logout")) {
      signedIn = false;
      return new Response(null, { status: 204 });
    }
    if (url.endsWith("/users/me")) {
      return signedIn
        ? json(200, { id: "U1", email: "a@b.c", systemAccessLevel: "admin" })
        : json(401, { error: { code: "UNAUTHORIZED", message: "no" } });
    }
    if (url.endsWith("/marketplace/me")) return json(200, { contentPolicyVersion: "2026-12-22", limits: {} });
    return json(404, {});
  });
  const client = createClient({ apiRoot: "https://x.test/api", fetchFn });
  return { calls, client, api: makeApi(client) };
}

let latest: Session;

function Probe() {
  const s = useSession();
  latest = s;
  return (
    <div>
      <p>status:{s.status}</p>
      <p>staff:{String(s.isStaff)}</p>
      <p>error:{s.error ? `${s.error.during}:${s.error.message}` : "none"}</p>
      <button onClick={() => void s.signOut()}>out</button>
      <button onClick={() => s.signIn()}>in</button>
    </div>
  );
}

type Answer = () => Response;

function scripted(answers: Record<string, Answer[]>) {
  const calls: string[] = [];
  const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const key = Object.keys(answers).find((k) => url.endsWith(k));
    const queue = key ? answers[key] : undefined;
    if (!queue?.length) return json(404, {});
    return (queue.length > 1 ? queue.shift()! : queue[0])();
  });
  const client = createClient({ apiRoot: "https://x.test/api", fetchFn });
  const api = makeApi(client);
  render(
    <SessionProvider client={client} api={api}>
      <Probe />
    </SessionProvider>,
  );
  return { calls };
}

const me200 = () => json(200, { id: "U1", email: "a@b.c", systemAccessLevel: "user" });
const mp200 = () => json(200, { contentPolicyVersion: "2026-12-22", limits: {} });
const status = (code: number) => () => json(code, { error: { code: "X", message: "server text" } });

describe("SessionProvider", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads the session, then signOut posts /sso/logout and returns to signedOut", async () => {
    const { calls, client, api } = setup();
    render(
      <SessionProvider client={client} api={api}>
        <Probe />
      </SessionProvider>,
    );
    expect(screen.getByText("status:loading")).toBeTruthy();
    await screen.findByText("status:signedIn");
    expect(screen.getByText("staff:true")).toBeTruthy();
    await userEvent.click(screen.getByText("out"));
    await screen.findByText("status:signedOut");
    expect(screen.getByText("staff:false")).toBeTruthy();
    const logout = calls.find((c) => c.url.endsWith("/sso/logout"));
    expect(logout?.url).toBe("https://x.test/api/sso/logout");
    expect(logout?.init.method).toBe("POST");
    expect(logout?.init.credentials).toBe("include");
    expect(calls.every((c) => c.init.credentials === "include")).toBe(true);
    expect(document.body.textContent).not.toContain("a@b.c");
  });

  it("signIn sends the browser to www login with the current URL as next", async () => {
    const { client, api } = setup();
    const location = { href: "https://marketplace.butteryai.com/systems/x?y=1" };
    vi.stubGlobal("location", location);
    render(
      <SessionProvider client={client} api={api}>
        <Probe />
      </SessionProvider>,
    );
    await screen.findByText("status:signedIn");
    act(() => screen.getByText("in").click());
    await waitFor(() =>
      expect(location.href).toBe(signInUrl(config.webOrigin, "https://marketplace.butteryai.com/systems/x?y=1")),
    );
  });

  it("refresh during a 5xx keeps the signed-in state", async () => {
    scripted({ "/users/me": [me200, status(503)], "/marketplace/me": [mp200] });
    await screen.findByText("status:signedIn");
    await act(() => latest.refresh());
    expect(screen.getByText("status:signedIn")).toBeTruthy();
    expect(screen.getByText("error:none")).toBeTruthy();
  });

  it("refresh during a 429 and the local 429 block keeps the signed-in state", async () => {
    const { calls } = scripted({
      "/users/me": [me200, () => new Response('{"error":"Too many requests."}', { status: 429 }), me200],
      "/marketplace/me": [mp200],
    });
    await screen.findByText("status:signedIn");
    await act(() => latest.refresh());
    expect(calls.filter((c) => c.endsWith("/users/me"))).toHaveLength(2);
    expect(screen.getByText("status:signedIn")).toBeTruthy();
    const before = calls.length;
    await act(() => latest.refresh());
    expect(calls.length).toBe(before);
    expect(screen.getByText("status:signedIn")).toBeTruthy();
  });

  it("a first-load 5xx is signed out with a load error", async () => {
    scripted({ "/users/me": [status(502)] });
    await screen.findByText("status:signedOut");
    expect(screen.getByText(/^error:load:/).textContent).toContain("our side");
    expect(document.body.textContent).not.toContain("server text");
  });

  it("a first-load network failure on marketplace /me is signed out with a load error", async () => {
    scripted({ "/users/me": [me200], "/marketplace/me": [() => { throw new TypeError("offline"); }] });
    await screen.findByText("status:signedOut");
    expect(screen.getByText(/^error:load:/)).toBeTruthy();
  });

  it("a 401 is signed out with no error", async () => {
    scripted({ "/users/me": [status(401)] });
    await screen.findByText("status:signedOut");
    expect(screen.getByText("error:none")).toBeTruthy();
  });

  it("retrying after a first-load failure signs in and clears the error", async () => {
    scripted({ "/users/me": [status(503), me200], "/marketplace/me": [mp200] });
    await screen.findByText(/^error:load:/);
    await act(() => latest.refresh());
    expect(screen.getByText("status:signedIn")).toBeTruthy();
    expect(screen.getByText("error:none")).toBeTruthy();
  });

  it("a failed logout keeps the signed-in state and sets a signOut error", async () => {
    scripted({ "/users/me": [me200], "/marketplace/me": [mp200], "/sso/logout": [status(500)] });
    await screen.findByText("status:signedIn");
    await act(() => latest.signOut());
    expect(screen.getByText(/^error:signOut:/)).toBeTruthy();
    expect(screen.getByText("status:signedIn")).toBeTruthy();
  });

  it("a 401 from logout means the session is already gone: signed out with no error", async () => {
    scripted({ "/users/me": [me200], "/marketplace/me": [mp200], "/sso/logout": [status(401)] });
    await screen.findByText("status:signedIn");
    await act(() => latest.signOut());
    expect(screen.getByText("status:signedOut")).toBeTruthy();
    expect(screen.getByText("error:none")).toBeTruthy();
  });

  it("a successful logout signs out without refetching /users/me", async () => {
    const { calls } = scripted({
      "/users/me": [me200, status(503)],
      "/marketplace/me": [mp200],
      "/sso/logout": [() => new Response(null, { status: 204 })],
    });
    await screen.findByText("status:signedIn");
    await act(() => latest.signOut());
    expect(screen.getByText("status:signedOut")).toBeTruthy();
    expect(screen.getByText("error:none")).toBeTruthy();
    expect(calls.filter((c) => c.endsWith("/users/me"))).toHaveLength(1);
  });

  it("useSession throws outside a provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/SessionProvider/);
    spy.mockRestore();
  });
});
