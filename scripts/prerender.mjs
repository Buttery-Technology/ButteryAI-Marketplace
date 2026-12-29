import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");

async function main() {
  const apiUrl = process.env.VITE_API_URL;
  if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) throw new Error("VITE_API_URL must be set to an absolute http(s) URL");

  const vite = await createServer({
    configFile: false,
    root,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": resolve(root, "src") } },
  });

  try {
    const { makeConfig } = await vite.ssrLoadModule("/src/lib/config.ts");
    const { fetchExport } = await vite.ssrLoadModule("/src/prerender/export.ts");
    const { planPages } = await vite.ssrLoadModule("/src/prerender/plan.ts");
    const { renderPage, renderRobots, renderSitemap } = await vite.ssrLoadModule("/src/prerender/render.ts");

    const { apiBase, siteOrigin } = makeConfig({ VITE_API_URL: apiUrl });
    const template = await readFile(resolve(dist, "index.html"), "utf8");
    const data = await fetchExport(fetch, apiBase);
    const pages = planPages(data, siteOrigin);

    for (const page of pages) {
      const target = resolve(dist, page.file);
      if (!target.startsWith(dist + sep)) throw new Error(`refusing to write outside dist: ${page.file}`);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, renderPage(template, page, siteOrigin));
    }
    await writeFile(resolve(dist, "sitemap.xml"), renderSitemap(pages, siteOrigin));
    await writeFile(resolve(dist, "robots.txt"), renderRobots(siteOrigin));

    console.log(
      `prerender: ${pages.length} pages from ${data.listings.length} listings, ${data.models?.length ?? 0} models, ` +
        `${data.hfModels?.length ?? 0} HF models, ${data.profiles?.length ?? 0} profiles` +
        `${data.truncated ? " (export truncated)" : ""}`,
    );
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error(`prerender: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
