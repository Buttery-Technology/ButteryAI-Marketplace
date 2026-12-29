import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "public/share");
const fontFile = resolve(root, "src/assets/fonts/sf-pro-rounded-bold.ttf");

const WIDTH = 1200;
const HEIGHT = 630;
const FONT_FAMILY = "SF Pro Rounded";
const INK = "#272d31";
const INK_SECONDARY = "#576773";
const TAGLINE = "Publish your AI. Use everyone else's.";
const HEX_HEIGHT = 300;
const TEXT_X = 470;
const RIGHT_LIMIT = WIDTH - 80;

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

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
  const { CATEGORIES, categoryLabel, specialistForCategory } = await vite.ssrLoadModule("/src/lib/categories.ts");
  const { SPECIALISTS } = await vite.ssrLoadModule("/src/components/SpecialistMark/specialists.ts");
  const { HEX_PATH, HEX_VIEWBOX } = await vite.ssrLoadModule("/src/components/SpecialistMark/hex.ts");

  const [vx, vy, vw, vh] = HEX_VIEWBOX.split(" ").map(Number);
  const scale = HEX_HEIGHT / vh;
  const markX = 120;
  const markY = (HEIGHT - HEX_HEIGHT) / 2;

  const mark = (color, glyph) => {
    const strokes = glyph
      ? `<g transform="translate(33 18) scale(1.25) translate(-12 -12)" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${glyph
          .map((d) => `<path d="${d}"/>`)
          .join("")}</g>`
      : "";
    return `<g transform="translate(${markX} ${markY}) scale(${scale}) translate(${-vx} ${-vy})"><path d="${HEX_PATH}" fill="${color}"/>${strokes}</g>`;
  };

  const text = (content, y, size, fill) =>
    `<text x="${TEXT_X}" y="${y}" font-family="${FONT_FAMILY}" font-weight="700" font-size="${size}" fill="${fill}">${esc(content)}</text>`;

  const image = { default: { color: SPECIALISTS.Contracts.color, glyph: null, lines: [text("ButteryAI", 300, 100, INK), text("Marketplace", 405, 100, INK), text(TAGLINE, 475, 34, INK_SECONDARY)] } };
  for (const category of CATEGORIES) {
    const direct = Object.keys(SPECIALISTS).find((n) => n.toLowerCase() === category);
    const specialist = SPECIALISTS[specialistForCategory([category], category)];
    image[category] = {
      color: specialist.color,
      glyph: direct ? SPECIALISTS[direct].glyph : null,
      lines: [text("ButteryAI Marketplace", 268, 40, INK_SECONDARY), text(categoryLabel(category), 385, 104, INK)],
    };
  }

  await mkdir(outDir, { recursive: true });
  for (const [name, { color, glyph, lines }] of Object.entries(image)) {
    const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${body}</svg>`;
    const options = { fitTo: { mode: "original" }, font: { fontFiles: [fontFile], loadSystemFonts: false, defaultFontFamily: FONT_FAMILY } };
    const bbox = new Resvg(svg(lines.join("")), options).getBBox();
    if (!bbox || bbox.x + bbox.width > RIGHT_LIMIT) throw new Error(`${name}: text runs past the right margin`);
    const resvg = new Resvg(svg(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#FFFFFF"/>${mark(color, glyph)}${lines.join("")}`), options);
    const png = resvg.render();
    if (png.width !== WIDTH || png.height !== HEIGHT) throw new Error(`${name}: rendered ${png.width}x${png.height}`);
    await writeFile(resolve(outDir, `${name}.png`), png.asPng());
    console.log(`${name}.png ${png.width}x${png.height} ${color}`);
  }
} finally {
  await vite.close();
}
