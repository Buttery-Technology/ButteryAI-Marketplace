import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { buildCsp } from "./config/csp";

const proxy = {
  "/api": { target: process.env.MARKETPLACE_PROXY_TARGET ?? "http://127.0.0.1:8080", changeOrigin: true },
};

const cspMeta = (apiRoot: string): Plugin => ({
  name: "marketplace-csp",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: buildCsp(apiRoot) }, injectTo: "head-prepend" },
  ],
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react(), cspMeta(env.VITE_API_URL || "/api")],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: { port: 5174, proxy },
    preview: { port: 4173, proxy },
    test: {
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
      css: false,
      include: ["src/**/*.test.{ts,tsx}", "config/**/*.test.ts", "scripts/**/*.test.ts"],
    },
  };
});
