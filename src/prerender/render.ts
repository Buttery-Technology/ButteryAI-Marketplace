import { escapeHtml } from "./escape";
import type { PagePlan } from "./plan";

const SHARE_META = /\b(?:name|property)=["'](?:description|og:(?:title|description|url|image|type)|twitter:(?:card|title|description|image))["']/i;
const CANONICAL = /\brel=["']canonical["']/i;

const origin = (siteOrigin: string) => siteOrigin.replace(/\/+$/, "");

export function renderPage(template: string, page: PagePlan, siteOrigin: string): string {
  const url = `${origin(siteOrigin)}${page.path}`;
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const image = escapeHtml(page.image);
  const tags = [
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ];

  const titleTag = `<title>${title}</title>`;
  let hadTitle = false;
  let html = template
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, () => {
      hadTitle = true;
      return titleTag;
    })
    .replace(/<meta\b[^>]*>\s*/gi, (tag) => (SHARE_META.test(tag) ? "" : tag))
    .replace(/<link\b[^>]*>\s*/gi, (tag) => (CANONICAL.test(tag) ? "" : tag));

  if (!/<\/head>/i.test(html)) throw new Error("prerender: template has no </head>");
  html = html.replace(/\s*<\/head>/i, () => `\n    ${[...(hadTitle ? [] : [titleTag]), ...tags].join("\n    ")}\n  </head>`);

  if (!/<div id="root">\s*<\/div>/.test(html)) throw new Error('prerender: template has no empty <div id="root">');
  return html.replace(/<div id="root">\s*<\/div>/, () => `<div id="root">${page.bodyHtml}</div>`);
}

export function renderSitemap(pages: readonly Pick<PagePlan, "path">[], siteOrigin: string): string {
  const base = origin(siteOrigin);
  const urls = ["/", ...pages.map((p) => p.path)].map((path) => `  <url><loc>${escapeHtml(`${base}${path}`)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export function renderRobots(siteOrigin: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin(siteOrigin)}/sitemap.xml\n`;
}
