import { describe, expect, it } from "vitest";
import { escapeHtml } from "./escape";
import { planPages, type PagePlan } from "./plan";
import { renderPage, renderRobots, renderSitemap } from "./render";

const ORIGIN = "https://marketplace.butteryai.com";

const TEMPLATE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta http-equiv="Content-Security-Policy" content="default-src &#39;self&#39;; script-src &#39;self&#39;;">

    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>ButteryAI Marketplace</title>
    <meta name="description" content="Publish your AI. Use everyone else's." />
    <meta property="og:title" content="ButteryAI Marketplace" />
    <meta property="og:description" content="Publish your AI. Use everyone else's." />
    <meta property="og:image" content="https://marketplace.butteryai.com/share/default.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ButteryAI" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#FFFFFF" />
    <link rel="icon" href="/favicon.ico" />
    <script type="module" crossorigin src="/assets/index-Aob2ay8E.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-BupGZHUt.css">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;

const L = (o: Record<string, unknown>) => ({ id: "ID", slug: "ok-slug", kind: "system", status: "public", title: "T", summary: "S",
  categories: ["finance"], publisher: { handle: "kim", displayName: "Kim" }, ...o });
const data = (o: Record<string, unknown>) => ({ generatedAt: "2026-12-26T00:00:00Z", truncated: false, listings: [], profiles: [], models: [], hfModels: [], ...o }) as never;

const EVIL = `"><script>alert(1)</script><meta name="x`;

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const metas = (doc: Document, attr: "name" | "property", value: string) => doc.querySelectorAll(`meta[${attr}="${value}"]`);

describe("renderPage", () => {
  const [page] = planPages(data({ listings: [L({ title: `${EVIL} & Co`, summary: `${EVIL} & more` })] }), ORIGIN);
  const out = renderPage(TEMPLATE, page, ORIGIN);
  const doc = parse(out);

  it("never lets attacker markup through", () => {
    expect(out).not.toContain("<script>alert");
    expect(out).not.toContain(`"><meta name="x`);
    expect(doc.querySelector('meta[name="x"]')).toBeNull();
    expect([...doc.querySelectorAll("script")].map((s) => s.getAttribute("src"))).toEqual(["/assets/index-Aob2ay8E.js"]);
  });

  it("writes exactly one title and one og:title, escaped", () => {
    expect(doc.querySelectorAll("title")).toHaveLength(1);
    expect(metas(doc, "property", "og:title")).toHaveLength(1);
    expect(out).toContain(`content="${escapeHtml(page.title)}"`);
    expect(metas(doc, "property", "og:title")[0].getAttribute("content")).toBe(page.title);
    expect(doc.title).toBe(page.title);
  });

  it("emits all ten head tags once, with an absolute og:image", () => {
    expect(doc.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    for (const p of ["og:title", "og:description", "og:url", "og:image", "og:type"]) expect(metas(doc, "property", p)).toHaveLength(1);
    for (const n of ["twitter:card", "twitter:title", "twitter:description", "twitter:image"]) expect(metas(doc, "name", n)).toHaveLength(1);
    expect(metas(doc, "name", "description")).toHaveLength(1);
    expect(metas(doc, "property", "og:image")[0].getAttribute("content")).toBe(`${ORIGIN}/share/finance.png`);
    expect(metas(doc, "name", "twitter:image")[0].getAttribute("content")).toBe(`${ORIGIN}/share/finance.png`);
    expect(metas(doc, "name", "twitter:card")[0].getAttribute("content")).toBe("summary_large_image");
    expect(metas(doc, "property", "og:type")[0].getAttribute("content")).toBe("website");
    expect(metas(doc, "property", "og:url")[0].getAttribute("content")).toBe(`${ORIGIN}/systems/ok-slug`);
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(`${ORIGIN}/systems/ok-slug`);
  });

  it("drops the template's own title, description and share tags", () => {
    expect(out).not.toContain("<title>ButteryAI Marketplace</title>");
    expect(out).not.toContain("Publish your AI. Use everyone else");
    expect(out).not.toContain("share/default.png");
    expect(metas(doc, "name", "description")[0].getAttribute("content")).toBe(page.description);
  });

  it("keeps the template's other tags and scripts", () => {
    expect(metas(doc, "property", "og:site_name")).toHaveLength(1);
    expect(metas(doc, "name", "theme-color")).toHaveLength(1);
    expect(doc.querySelector('meta[http-equiv="Content-Security-Policy"]')).not.toBeNull();
    expect(doc.querySelector('link[rel="stylesheet"]')).not.toBeNull();
    expect(doc.querySelector('link[rel="icon"]')).not.toBeNull();
  });

  it("places the escaped title and a profile link inside #root", () => {
    const root = doc.getElementById("root")!;
    expect(root.querySelector("h1")?.textContent).toBe(`${EVIL} & Co`);
    expect(root.querySelector('a[href="/@kim"]')?.textContent).toBe("Kim");
    expect(out).toContain(`<h1>${escapeHtml(`${EVIL} & Co`)}</h1>`);
  });

  it("leaves $ replacement patterns in values untouched", () => {
    const tricky: PagePlan = { ...page, title: "$& $1 $` $'", description: "$& $$", bodyHtml: "<p>$& $1</p>" };
    const html = renderPage(TEMPLATE, tricky, ORIGIN);
    const d = parse(html);
    expect(d.title).toBe("$& $1 $` $'");
    expect(metas(d, "name", "description")[0].getAttribute("content")).toBe("$& $$");
    expect(d.getElementById("root")!.innerHTML).toBe("<p>$&amp; $1</p>");
  });

  it("fails loudly when the template has no empty #root", () => {
    expect(() => renderPage(TEMPLATE.replace('<div id="root"></div>', ""), page, ORIGIN)).toThrow(/root/);
    expect(() => renderPage(TEMPLATE.replace("</head>", ""), page, ORIGIN)).toThrow(/head/);
  });

  it("works on a minimal template without a description tag", () => {
    const min = `<html><head><title>x</title></head><body><div id="root"></div></body></html>`;
    const d = parse(renderPage(min, page, ORIGIN));
    expect(d.title).toBe(page.title);
    expect(metas(d, "name", "description")).toHaveLength(1);
  });

  it("escapes values in the url and image attributes too", () => {
    const hostile: PagePlan = { ...page, path: `/x"><script>alert(1)</script>`, image: `https://e.test/a"onerror="x.png` };
    const html = renderPage(TEMPLATE, hostile, ORIGIN);
    expect(html).not.toContain("<script>alert");
    expect(parse(html).querySelectorAll("[onerror]")).toHaveLength(0);
  });
});

describe("renderSitemap and renderRobots", () => {
  const pages = planPages(data({ listings: [L({}), L({ slug: "two" })], profiles: [{ profile: { handle: "kim", displayName: "K" }, listingSlugs: [] }] }), ORIGIN);

  it("lists the home page and every planned path", () => {
    const xml = renderSitemap(pages, ORIGIN);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([
      `${ORIGIN}/`, `${ORIGIN}/systems/ok-slug`, `${ORIGIN}/systems/two`, `${ORIGIN}/@kim`,
    ]);
  });

  it("is well-formed XML", () => {
    const d = new DOMParser().parseFromString(renderSitemap(pages, ORIGIN), "application/xml");
    expect(d.querySelector("parsererror")).toBeNull();
  });

  it("escapes locations", () => {
    const xml = renderSitemap([{ ...pages[0], path: "/a&b" }], ORIGIN);
    expect(xml).toContain("<loc>https://marketplace.butteryai.com/a&amp;b</loc>");
  });

  it("points robots.txt at the sitemap", () => {
    expect(renderRobots(ORIGIN)).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  });
});
