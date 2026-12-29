import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/api/client";
import { makeApi } from "@/api/marketplace";
import { config } from "@/lib/config";
import { signInUrl } from "./session";
import { SessionProvider, useSession } from "./SessionContext";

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

function Probe() {
  const s = useSession();
  return (
    <div>
      <p>status:{s.status}</p>
      <p>staff:{String(s.isStaff)}</p>
      <button onClick={() => void s.signOut()}>out</button>
      <button onClick={() => s.signIn()}>in</button>
    </div>
  );
}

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

  it("useSession throws outside a provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/SessionProvider/);
    spy.mockRestore();
  });
});
