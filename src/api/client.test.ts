import { describe, expect, it, vi } from "vitest";
import { ApiError, createClient } from "./client";

const res = (status: number, body?: unknown, text?: string) =>
  new Response(status === 204 ? null : text ?? JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const setup = (...responses: Response[]) => {
  const fetchFn = vi.fn(async () => responses.shift() ?? res(500, {}));
  let t = 1_000;
  const client = createClient({ apiRoot: "https://x.test/api", fetchFn: fetchFn as unknown as typeof fetch, now: () => t });
  return { client, fetchFn, tick: (ms: number) => (t += ms) };
};

describe("client", () => {
  it("sends credentialed GETs with only Accept and an encoded query", async () => {
    const { client, fetchFn } = setup(res(200, { items: [] }));
    await client.get("/marketplace/listings", { q: "a b", kind: undefined, limit: 6 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://x.test/api/marketplace/listings?q=a%20b&limit=6");
    expect(init.credentials).toBe("include");
    expect(init.method).toBe("GET");
    expect(Object.keys(init.headers as Record<string, string>)).toEqual(["Accept"]);
  });
  it("sends JSON bodies with Content-Type and never X-Buttery-Org", async () => {
    const { client, fetchFn } = setup(res(201, { id: "A" }));
    await client.send("POST", "/marketplace/reports", { note: "n" });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.keys(init.headers as Record<string, string>).sort()).toEqual(["Accept", "Content-Type"]);
    expect(init.body).toBe('{"note":"n"}');
  });
  it("sends Content-Type on body-less writes", async () => {
    for (const method of ["DELETE", "PUT", "POST"] as const) {
      const { client, fetchFn } = setup(res(204));
      await client.send(method, "/marketplace/listings/1/favorite");
      const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
      expect(init.method).toBe(method);
      expect(init.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json" });
      expect(init.body).toBeUndefined();
    }
  });
  it("resolves undefined on 204", async () => {
    expect(await setup(res(204)).client.send("PUT", "/marketplace/listings/1/favorite")).toBeUndefined();
  });
  it("maps the error envelope", async () => {
    const { client } = setup(res(409, { error: { code: "SLUG_TAKEN", message: "m", details: { a: 1 } } }));
    const err = await client.send("POST", "/marketplace/listings", {}).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: "SLUG_TAKEN", message: "m", details: { a: 1 } });
  });
  it("handles a non-JSON 502 and a network failure", async () => {
    const a = (await setup(res(502, undefined, "<html>bad gateway</html>")).client.get("/x").catch((e) => e)) as ApiError;
    expect(a).toMatchObject({ status: 502, code: undefined });
    expect(a.message).not.toContain("<html>");
    const fetchFn = vi.fn(async () => { throw new TypeError("fail"); });
    const c = createClient({ apiRoot: "https://x.test/api", fetchFn: fetchFn as unknown as typeof fetch });
    expect(await c.get("/x").catch((e) => e)).toMatchObject({ status: 0 });
  });
  it("blocks for 60 s after a 429 string body and does not touch the network", async () => {
    const { client, fetchFn, tick } = setup(res(429, { error: "Too many requests. Try again later." }), res(200, {}));
    await expect(client.get("/a")).rejects.toMatchObject({ status: 429 });
    await expect(client.get("/b")).rejects.toMatchObject({ code: "RATE_LIMITED_LOCAL" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    tick(60_001);
    await expect(client.get("/c")).resolves.toEqual({});
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
  it("never retries a failed write", async () => {
    const { client, fetchFn } = setup(res(502, undefined, "x"), res(201, { id: "1" }));
    await expect(client.send("POST", "/marketplace/listings", {})).rejects.toMatchObject({ status: 502 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
