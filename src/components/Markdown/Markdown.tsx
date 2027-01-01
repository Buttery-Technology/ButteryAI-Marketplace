import { useMemo } from "react";
import { renderMarkdown } from "@/lib/markdown";
import styles from "./Markdown.module.scss";

export function Markdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  if (!html) return null;
  return <div className={[styles.markdown, className].filter(Boolean).join(" ")} dangerouslySetInnerHTML={{ __html: html }} />;
}

export default Markdown;
