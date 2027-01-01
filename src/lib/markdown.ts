import DOMPurify from "dompurify";
import { Marked } from "marked";

const ALLOWED_TAGS = [
  "p", "br", "strong", "em", "del", "code", "pre", "blockquote", "ul", "ol", "li",
  "h2", "h3", "h4", "hr", "a", "table", "thead", "tbody", "tr", "th", "td", "#text",
];
const FORBID_TAGS = ["img", "picture", "svg", "iframe", "form", "style", "script"];

const marked = new Marked({
  async: false,
  gfm: true,
  breaks: false,
  walkTokens(token) {
    if (token.type === "heading") token.depth = Math.min(Math.max(token.depth, 2), 4);
  },
});

const purify = DOMPurify();
purify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A" && node.hasAttribute("href")) {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "nofollow noopener noreferrer ugc");
  }
});

export function renderMarkdown(src: string): string {
  if (!src || !purify.isSupported) return "";
  const raw = marked.parse(src) as string;
  return purify
    .sanitize(raw, {
      ALLOWED_TAGS,
      ALLOWED_ATTR: ["href", "title"],
      ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
      FORBID_TAGS,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: true,
    })
    .trim();
}
