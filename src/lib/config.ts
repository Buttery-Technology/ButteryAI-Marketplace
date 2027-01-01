export type Config = {
  apiRoot: string;
  apiBase: string;
  webOrigin: string;
  siteOrigin: string;
  appHandlerLive: boolean;
};

const trimSlash = (s: string) => s.replace(/\/+$/, "");

export function makeConfig(env: Record<string, string | undefined>): Config {
  const apiRoot = trimSlash(env.VITE_API_URL || "/api");
  return {
    apiRoot,
    apiBase: `${apiRoot}/marketplace`,
    webOrigin: trimSlash(env.VITE_WEB_ORIGIN || "https://www.butteryai.com"),
    siteOrigin: "https://marketplace.butteryai.com",
    appHandlerLive: env.VITE_APP_HANDLER_LIVE === "true",
  };
}

export const config = makeConfig({
  VITE_API_URL: import.meta.env.VITE_API_URL,
  VITE_WEB_ORIGIN: import.meta.env.VITE_WEB_ORIGIN,
  VITE_APP_HANDLER_LIVE: import.meta.env.VITE_APP_HANDLER_LIVE,
});
