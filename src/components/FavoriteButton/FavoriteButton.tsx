import { useState } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./FavoriteButton.module.scss";

type Props = { listingID: string; initial: boolean };

export function FavoriteButton({ listingID, initial }: Props) {
  const api = useApi();
  const session = useSession();
  const [on, setOn] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session.status === "signedOut")
    return <SignInLink className={`${buttons.ghost} ${buttons.small}`}>Sign in to favorite</SignInLink>;

  const toggle = async () => {
    const next = !on;
    setOn(next);
    setPending(true);
    setError(null);
    try {
      await (next ? api.favorite(listingID) : api.unfavorite(listingID));
    } catch (err) {
      setOn(!next);
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={`${buttons.ghost} ${buttons.small}`}
        aria-pressed={on}
        disabled={pending || session.status !== "signedIn"}
        onClick={toggle}
      >
        {on ? "Favorited" : "Favorite"}
      </button>
      {error ? (
        <span className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export default FavoriteButton;
