import type { ExportResponse } from "@/api/types";

export async function fetchExport(fetchFn: typeof fetch, apiBase: string): Promise<ExportResponse> {
  const res = await fetchFn(`${apiBase.replace(/\/+$/, "")}/export`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (res.status !== 200) throw new Error(`export request returned ${res.status}`);
  const body: unknown = await res.json();
  if (!body || typeof body !== "object" || !Array.isArray((body as { listings?: unknown }).listings)) {
    throw new Error("export response has no listings array");
  }
  return body as ExportResponse;
}
