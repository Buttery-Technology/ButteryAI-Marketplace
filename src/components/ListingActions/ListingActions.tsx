import { useEffect, useRef, useState } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { ListingSummary, Viewer } from "@/api/types";
import { ReportButton } from "@/components/ReportButton/ReportButton";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { config } from "@/lib/config";
import { listingPath } from "@/lib/routes";
import { useSession } from "@/session/SessionContext";
import styles from "./ListingActions.module.scss";

type Props = { listing: ListingSummary; viewer?: Viewer };

export function ListingActions({ listing, viewer }: Props) {
  const api = useApi();
  const session = useSession();
  const [favorited, setFavorited] = useState(viewer?.favorited ?? false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const known = viewer?.favorited;

  useEffect(() => {
    if (known !== undefined) setFavorited(known);
  }, [known]);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function toggle() {
    if (busy) return;
    const next = !favorited;
    setFavorited(next);
    setBusy(true);
    setError(null);
    try {
      await (next ? api.favorite(listing.id) : api.unfavorite(listing.id));
    } catch (err) {
      setFavorited(!next);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    const url = `${config.siteOrigin}${listingPath(listing)}`;
    setError(null);
    if (typeof navigator.share === "function") {
      await navigator.share({ title: listing.title, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy the link.");
    }
  }

  return (
    <div className={styles.actions}>
      {session.status === "signedOut" ? (
        <SignInLink className={styles.action}>Favorite</SignInLink>
      ) : session.status === "signedIn" && viewer ? (
        <button type="button" className={styles.action} aria-pressed={favorited} disabled={busy} onClick={toggle}>
          Favorite
        </button>
      ) : null}
      <button type="button" className={styles.action} onClick={share}>
        {copied ? "Link copied" : "Share"}
      </button>
      <ReportButton targetType="listing" targetID={listing.id} />
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default ListingActions;
