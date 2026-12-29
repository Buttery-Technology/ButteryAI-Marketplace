import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./markdown";

const html = (s: string) => renderMarkdown(s);
describe("renderMarkdown", () => {
  it("renders basic Markdown", () => {
    expect(html("**bold** and `code`")).toContain("<strong>bold</strong>");
    expect(html("- a\n- b")).toContain("<li>a</li>");
  });
  it.each([
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "![x](https://evil.test/p.png)", "<iframe src=https://evil.test></iframe>",
    "<svg onload=alert(1)>", "<style>body{display:none}</style>", "<form action=https://evil.test><input></form>",
    "<a href=\"javascript:alert(1)\">x</a>", "[x](javascript:alert(1))", "[x](data:text/html;base64,AAAA)", "<div onclick=alert(1)>x</div>",
  ])("strips %s", (src) => {
    const out = html(src);
    expect(out).not.toMatch(/<(script|img|iframe|svg|style|form|input)\b/i);
    expect(out).not.toMatch(/javascript:|data:text|onerror|onload|onclick/i);
  });
  it("hardens kept links", () => {
    const out = html("[ok](https://example.com/a) and [mail](mailto:a@b.co)");
    expect(out).toContain('href="https://example.com/a"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="nofollow noopener noreferrer ugc"');
    expect(out).toContain('href="mailto:a@b.co"');
  });
  it("drops page-level headings", () => expect(html("# Big")).not.toContain("<h1"));
  it("returns an empty string for empty input", () => expect(html("")).toBe(""));
});

describe("renderMarkdown extras", () => {
  it("demotes h1 to h2 and h5/h6 to h4, keeping the text", () => {
    expect(html("# Big")).toBe("<h2>Big</h2>");
    expect(html("###### Small")).toBe("<h4>Small</h4>");
  });
  it("overrides publisher target and rel on raw links", () => {
    const out = html('<a href="https://x.test" target="_self" rel="opener" title="t">x</a>');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="nofollow noopener noreferrer ugc"');
    expect(out).not.toContain("_self");
    expect(out).not.toMatch(/rel="opener"/);
  });
  it("keeps a GFM table", () => {
    expect(html("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<td>1</td>");
  });
});
