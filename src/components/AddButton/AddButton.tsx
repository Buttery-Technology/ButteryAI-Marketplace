import { useEffect, useId, useRef, useState } from "react";
import type { ListingSummary } from "@/api/types";
import { ADD_COMING_COPY, addTarget, DOWNLOAD_URL, openExternal, startAddFlow } from "@/lib/addFlow";
import buttons from "@/styles/buttons.module.scss";
import styles from "./AddButton.module.scss";

type Props = {
  listing: Pick<ListingSummary, "id" | "currentVersion" | "installable" | "status">;
  live: boolean;
  open?: (url: string) => void;
};

const primary = `${buttons.primary} ${buttons.small}`;

export function AddButton({ listing, live, open = openExternal }: Props) {
  const [fallback, setFallback] = useState(false);
  const comingID = useId();
  const cancel = useRef<(() => void) | null>(null);
  const inFlight = useRef(false);
  useEffect(() => () => cancel.current?.(), []);

  const target = listing.installable && listing.status === "public" ? addTarget(listing) : null;
  if (!target)
    return (
      <span className={styles.wrap}>
        <button type="button" className={primary} disabled>
          Can't be added yet
        </button>
      </span>
    );
  if (!live)
    return (
      <span className={styles.wrap}>
        <button type="button" className={primary} disabled aria-describedby={comingID}>
          Add to ButteryAI
        </button>
        <span id={comingID} className={styles.note}>
          {ADD_COMING_COPY}
        </span>
      </span>
    );

  const add = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFallback(false);
    cancel.current = startAddFlow({
      ...target,
      open,
      onFallback: () => setFallback(true),
      onEnd: () => {
        inFlight.current = false;
      },
      win: window,
    });
  };

  return (
    <span className={styles.wrap}>
      <button type="button" className={primary} onClick={add}>
        Add to ButteryAI
      </button>
      {fallback ? (
        <span className={styles.note} role="status">
          Don't have the app? <a href={DOWNLOAD_URL}>Get ButteryAI</a>
        </span>
      ) : null}
    </span>
  );
}

export default AddButton;
