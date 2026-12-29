import { useId, useState, type FormEvent } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { Profile } from "@/api/types";
import { isHttpsUrl } from "@/components/Avatar/Avatar";
import { validateHandle } from "@/lib/handle";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Me.module.scss";

const CONTENT_POLICY_URL = "https://buttery.technology/content-policy";
const NAME_LIMIT = 60;
const AVATAR_LIMIT = 300;
const BIO_LIMIT = 500;

const avatarProblem = (url: string) =>
  url !== "" && (url.length > AVATAR_LIMIT || !isHttpsUrl(url)) ? "Use an https:// link to an image." : null;

export function ProfileForm({ profile }: { profile?: Profile }) {
  const api = useApi();
  const session = useSession();
  const ids = useId();
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [avatarURL, setAvatarURL] = useState(profile?.avatarURL ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [accepted, setAccepted] = useState(false);
  const [phase, setPhase] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  const lockedHandle = profile?.handle;
  const handleText = lockedHandle ?? handle;
  const handleProblem = lockedHandle || handle === "" ? null : validateHandle(handle);
  const avatar = avatarURL.trim();
  const avatarError = avatarProblem(avatar);
  const name = displayName.trim();
  const ready = handleText !== "" && !handleProblem && name !== "" && !avatarError && accepted && phase !== "saving";

  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setPhase("idle");
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setPhase("saving");
    setError(null);
    const about = bio.trim();
    try {
      await api.putProfile({
        handle: handleText,
        displayName: name,
        ...(avatar ? { avatarURL: avatar } : {}),
        ...(about ? { bio: about } : {}),
        acceptContentPolicy: true,
      });
      await session.refresh();
      setPhase("saved");
    } catch (err) {
      setError(errorMessage(err));
      setPhase("idle");
    }
  };

  const busy = phase === "saving";

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor={`${ids}-handle`}>Handle</label>
        <input
          id={`${ids}-handle`}
          className={styles.input}
          value={handleText}
          disabled={Boolean(lockedHandle) || busy}
          maxLength={30}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={handleProblem ? true : undefined}
          aria-describedby={`${ids}-handle-note`}
          onChange={edit(setHandle)}
        />
        <p id={`${ids}-handle-note`} className={handleProblem ? styles.problem : styles.hint}>
          {handleProblem ?? (lockedHandle ? "Your handle can't be changed." : "Your page lives at /@handle. You can't change it later.")}
        </p>
      </div>
      <div className={styles.field}>
        <label htmlFor={`${ids}-name`}>Display name</label>
        <input
          id={`${ids}-name`}
          className={styles.input}
          value={displayName}
          disabled={busy}
          maxLength={NAME_LIMIT}
          autoComplete="name"
          onChange={edit(setDisplayName)}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={`${ids}-avatar`}>Avatar URL (optional)</label>
        <input
          id={`${ids}-avatar`}
          className={styles.input}
          type="url"
          inputMode="url"
          value={avatarURL}
          disabled={busy}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={avatarError ? true : undefined}
          aria-describedby={avatarError ? `${ids}-avatar-note` : undefined}
          onChange={edit(setAvatarURL)}
        />
        {avatarError ? (
          <p id={`${ids}-avatar-note`} className={styles.problem}>
            {avatarError}
          </p>
        ) : null}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${ids}-bio`}>Bio (optional)</label>
        <textarea
          id={`${ids}-bio`}
          className={styles.input}
          rows={4}
          value={bio}
          disabled={busy}
          maxLength={BIO_LIMIT}
          onChange={edit(setBio)}
        />
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={accepted} disabled={busy} onChange={(e) => setAccepted(e.target.checked)} />
        <span>
          I&apos;ve read the{" "}
          <a href={CONTENT_POLICY_URL} target="_blank" rel="noopener noreferrer">
            Content Policy
          </a>
        </span>
      </label>
      <div className={styles.actions}>
        <button type="submit" className={`${buttons.primary} ${buttons.small}`} disabled={!ready}>
          {busy ? "Saving" : "Save profile"}
        </button>
        {phase === "saved" ? (
          <span role="status" className={styles.saved}>
            Saved.
          </span>
        ) : null}
        {error ? (
          <p role="alert" className={styles.problem}>
            {error}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export default ProfileForm;
