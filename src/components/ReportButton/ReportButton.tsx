import { useId, useState, type FormEvent } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { ReportReason, ReportTargetType } from "@/api/types";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./ReportButton.module.scss";

const REASONS: readonly [ReportReason, string][] = [
  ["spam", "Spam"],
  ["abuse", "Abuse or harassment"],
  ["illegal", "Illegal content"],
  ["copyright", "Copyright"],
  ["malware", "Malware"],
  ["misleading", "Misleading"],
  ["other", "Something else"],
];

const NOTE_LIMIT = 1000;

type Props = { targetType: ReportTargetType; targetID: string; className?: string };

export function ReportButton({ targetType, targetID, className }: Props) {
  const api = useApi();
  const session = useSession();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const trigger = [buttons.link, styles.trigger, className].filter(Boolean).join(" ");

  if (session.status === "loading") return null;
  if (session.status === "signedOut") return <SignInLink className={trigger}>Report</SignInLink>;
  if (phase === "done")
    return (
      <span role="status" className={styles.done}>
        Thanks. We'll take a look.
      </span>
    );
  if (!open)
    return (
      <button type="button" className={trigger} onClick={() => setOpen(true)}>
        Report
      </button>
    );

  const left = NOTE_LIMIT - note.length;
  const sending = phase === "sending";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending || reason === "") return;
    setPhase("sending");
    setError(null);
    const text = note.trim();
    try {
      await api.report({ targetType, targetID, reason, ...(text ? { note: text } : {}) });
      setPhase("done");
    } catch (err) {
      setError(errorMessage(err));
      setPhase("idle");
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.field} htmlFor={`${ids}-reason`}>
        Reason
      </label>
      <select
        id={`${ids}-reason`}
        className={styles.input}
        value={reason}
        disabled={sending}
        onChange={(e) => setReason(e.target.value as ReportReason | "")}
      >
        <option value="" disabled>
          Choose a reason
        </option>
        {REASONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <label className={styles.field} htmlFor={`${ids}-note`}>
        Note (optional)
      </label>
      <textarea
        id={`${ids}-note`}
        className={styles.input}
        rows={3}
        value={note}
        disabled={sending}
        onChange={(e) => setNote(e.target.value)}
      />
      <span className={left < 0 ? styles.over : styles.count}>{left >= 0 ? `${left} left` : `${-left} over`}</span>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      <div className={styles.buttons}>
        <button
          type="submit"
          className={`${buttons.primary} ${buttons.small}`}
          disabled={sending || reason === "" || left < 0}
        >
          {sending ? "Sending" : "Send report"}
        </button>
        <button type="button" className={`${buttons.ghost} ${buttons.small}`} disabled={sending} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default ReportButton;
