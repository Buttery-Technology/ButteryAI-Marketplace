import { describe, expect, it, vi } from "vitest";
import { fetchExport } from "./export";

const GOOD = { generatedAt: "2026-12-26T00:00:00Z", truncated: false, listings: [], profiles: [], models: [], hfModels: [] };
const json = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const BASE = "https://server.butteryai.com/api/marketplace";

describe("fetchExport", () => {
  it("resolves a good body and requests <apiBase>/export", async () => {
    const f = vi.fn(async () => json(GOOD));
    await expect(fetchExport(f as unknown as typeof fetch, BASE)).resolves.toEqual(GOOD);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe(`${BASE}/export`);
  });
  it("passes a 60 second timeout signal to the request", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const f = vi.fn(async () => json(GOOD));
    await fetchExport(f as unknown as typeof fetch, BASE);
    expect(timeout).toHaveBeenCalledWith(60_000);
    const init = (f.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal?.aborted).toBe(false);
    timeout.mockRestore();
  });
  it("ignores a trailing slash on the base", async () => {
    const f = vi.fn(async () => json(GOOD));
    await fetchExport(f as unknown as typeof fetch, `${BASE}/`);
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe(`${BASE}/export`);
  });
  it("rejects a 500", async () => {
    await expect(fetchExport((async () => json({ error: "boom" }, 500)) as typeof fetch, BASE)).rejects.toThrow(/500/);
  });
  it("rejects a non-200 success such as 204", async () => {
    await expect(fetchExport((async () => new Response(null, { status: 204 })) as typeof fetch, BASE)).rejects.toThrow(/204/);
  });
  it("rejects a 200 with an object that has no listings array", async () => {
    await expect(fetchExport((async () => json({})) as typeof fetch, BASE)).rejects.toThrow(/listings/);
    await expect(fetchExport((async () => json({ listings: {} })) as typeof fetch, BASE)).rejects.toThrow(/listings/);
  });
  it("rejects bodies that are not an object", async () => {
    for (const body of ["null", "[]", '"x"', "7"]) {
      await expect(fetchExport((async () => json(body)) as typeof fetch, BASE)).rejects.toThrow(/listings/);
    }
  });
  it("rejects a body that is not JSON", async () => {
    await expect(fetchExport((async () => json("<html>")) as typeof fetch, BASE)).rejects.toThrow();
  });
  it("rejects when the network call throws", async () => {
    await expect(fetchExport((async () => { throw new TypeError("fetch failed"); }) as typeof fetch, BASE)).rejects.toThrow(/fetch failed/);
  });
});
