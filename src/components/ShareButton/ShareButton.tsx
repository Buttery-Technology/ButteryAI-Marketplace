import { useEffect, useRef, useState } from "react";
import buttons from "@/styles/buttons.module.scss";
import styles from "./ShareButton.module.scss";

const COPIED_MS = 2000;

const isAbort = (err: unknown) => err instanceof DOMException && err.name === "AbortError";

export function ShareButton({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const share = async () => {
    setError(null);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if (isAbort(err)) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      clearTimeout(timer.current);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setError("Couldn't copy the link.");
    }
  };

  return (
    <span className={styles.wrap}>
      <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={share}>
        {copied ? "Link copied" : "Share"}
      </button>
      {error ? (
        <span className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export default ShareButton;
