import type { Client } from "@/api/client";
import { makeApi, type Api } from "@/api/marketplace";

const inert: Client = {
  get: () => Promise.reject(new Error("inert client")),
  send: () => Promise.reject(new Error("inert client")),
  blockedUntil: () => 0,
};

export const API_METHODS = Object.keys(makeApi(inert)) as (keyof Api)[];

export function fakeApi(overrides: Partial<Api> = {}): Api {
  const api = {} as Record<keyof Api, unknown>;
  for (const name of API_METHODS) {
    api[name] =
      overrides[name] ??
      (() => {
        throw new Error(`unexpected call ${name}`);
      });
  }
  return api as Api;
}
