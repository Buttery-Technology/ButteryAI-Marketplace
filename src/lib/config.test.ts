import { describe, expect, it } from "vitest";
import { makeConfig } from "./config";

describe("makeConfig", () => {
  it("defaults to the dev proxy and production origins", () => {
    expect(makeConfig({})).toEqual({
      apiRoot: "/api", apiBase: "/api/marketplace",
      webOrigin: "https://www.butteryai.com", siteOrigin: "https://marketplace.butteryai.com", appHandlerLive: false,
    });
  });
  it("uses VITE_API_URL without a trailing slash", () => {
    const c = makeConfig({ VITE_API_URL: "https://server-staging.butteryai.com/api/" });
    expect(c.apiRoot).toBe("https://server-staging.butteryai.com/api");
    expect(c.apiBase).toBe("https://server-staging.butteryai.com/api/marketplace");
  });
  it("reads the app handler flag as a strict true", () => {
    expect(makeConfig({ VITE_APP_HANDLER_LIVE: "true" }).appHandlerLive).toBe(true);
    expect(makeConfig({ VITE_APP_HANDLER_LIVE: "1" }).appHandlerLive).toBe(false);
    expect(makeConfig({ VITE_APP_HANDLER_LIVE: "" }).appHandlerLive).toBe(false);
  });
  it("strips a trailing slash from the web origin", () => {
    expect(makeConfig({ VITE_WEB_ORIGIN: "http://localhost:5173/" }).webOrigin).toBe("http://localhost:5173");
  });
});
