import { useLocation, useNavigate } from "react-router-dom";
import type { ListingStatus } from "@/api/types";
import { Notice } from "@/components/Notice/Notice";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Flash.module.scss";

export type FlashMessage =
  | { kind: "published"; title: string; status: ListingStatus }
  | { kind: "saved" }
  | { kind: "deleted"; title: string };

export const flashState = (flash: FlashMessage) => ({ flash });

function flashText(state: unknown): string | null {
  if (!state || typeof state !== "object") return null;
  const flash = (state as { flash?: unknown }).flash;
  if (!flash || typeof flash !== "object") return null;
  const { kind, title, status } = flash as Record<string, unknown>;
  if (kind === "saved") return "Changes saved.";
  if (typeof title !== "string" || !title) return null;
  if (kind === "deleted") return `${title} was deleted.`;
  if (kind !== "published") return null;
  if (status === "inReview") return `${title} was submitted. First listings are usually reviewed within a day.`;
  if (status === "public") return `${title} is published.`;
  return null;
}

export function Flash() {
  const location = useLocation();
  const navigate = useNavigate();
  const text = flashText(location.state);
  if (!text) return null;
  const dismiss = () =>
    navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
  return (
    <div className={styles.wrap}>
      <Notice
        banner
        role="status"
        title={text}
        actions={
          <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={dismiss}>
            Dismiss
          </button>
        }
      />
    </div>
  );
}

export default Flash;
