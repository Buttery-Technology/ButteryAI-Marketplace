export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, code: string | undefined, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type Query = Record<string, string | number | boolean | undefined>;
export type WriteMethod = "POST" | "PUT" | "DELETE";

export type Client = {
  get<T>(path: string, query?: Query): Promise<T>;
  send<T>(method: WriteMethod, path: string, body?: unknown): Promise<T>;
  blockedUntil(): number;
};

type ClientOptions = { apiRoot: string; fetchFn?: typeof fetch; now?: () => number };

const BACKOFF_MS = 60_000;

const queryString = (query?: Query): string => {
  if (!query) return "";
  const parts = Object.entries(query)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

const parseEnvelope = (text: string): { code?: string; message: string; details?: unknown } | null => {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    const error = (parsed as { error?: unknown }).error;
    if (!error || typeof error !== "object") return null;
    const { code, message, details } = error as { code?: unknown; message?: unknown; details?: unknown };
    if (typeof message !== "string") return null;
    return { code: typeof code === "string" ? code : undefined, message, details };
  } catch {
    return null;
  }
};

const globalFetch: typeof fetch = (input, init) => fetch(input, init);

export function createClient({ apiRoot, fetchFn = globalFetch, now = Date.now }: ClientOptions): Client {
  let blocked = 0;

  async function request<T>(method: "GET" | WriteMethod, path: string, query?: Query, body?: unknown): Promise<T> {
    if (now() < blocked) throw new ApiError(429, "RATE_LIMITED_LOCAL", "Rate limited. Wait a minute before trying again.");
    const headers: Record<string, string> = { Accept: "application/json" };
    const init: RequestInit = { method, credentials: "include", headers };
    if (method !== "GET") headers["Content-Type"] = "application/json";
    if (body !== undefined) init.body = JSON.stringify(body);
    let res: Response;
    try {
      res = await fetchFn(`${apiRoot}${path}${queryString(query)}`, init);
    } catch {
      throw new ApiError(0, undefined, "Network request failed");
    }
    if (res.status === 204) return undefined as T;
    if (res.ok) {
      const text = await res.text().catch(() => "");
      if (text === "") return undefined as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new ApiError(res.status, "BAD_RESPONSE", `Unreadable response (${res.status})`);
      }
    }
    if (res.status === 429) blocked = now() + BACKOFF_MS;
    const envelope = parseEnvelope(await res.text().catch(() => ""));
    if (envelope) throw new ApiError(res.status, envelope.code, envelope.message, envelope.details);
    throw new ApiError(res.status, undefined, `Request failed (${res.status})`);
  }

  return {
    get: <T>(path: string, query?: Query) => request<T>("GET", path, query),
    send: <T>(method: WriteMethod, path: string, body?: unknown) => request<T>(method, path, undefined, body),
    blockedUntil: () => blocked,
  };
}
