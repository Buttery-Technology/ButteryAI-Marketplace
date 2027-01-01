import { useState } from "react";
import { useApi } from "@/api/context";
import type { ReportReason, ReportTargetType } from "@/api/types";
import { Composer, SelectField, type ComposerField } from "@/components/Composer/Composer";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./ReportDialog.module.scss";

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam", label: "Spam" },
  { value: "abuse", label: "Abuse or harassment" },
  { value: "illegal", label: "Illegal content" },
  { value: "copyright", label: "Copyright" },
  { value: "malware", label: "Malware or unsafe instructions" },
  { value: "misleading", label: "Misleading" },
  { value: "other", label: "Something else" },
];

const REASON_OPTIONS = [{ value: "", label: "Choose a reason" }, ...REPORT_REASONS];
const NOTE: ComposerField[] = [{ name: "note", label: "Note (optional)", max: 1000, multiline: true }];
const isReason = (v: string): v is ReportReason => REPORT_REASONS.some((r) => r.value === v);

type Props = { targetType: ReportTargetType; targetID: string };

export function ReportDialog({ targetType, targetID }: Props) {
  const api = useApi();
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);

  const close = () => {
    setOpen(false);
    setReason("");
  };

  const send = async ({ note }: Record<string, string>) => {
    if (!isReason(reason)) return;
    await api.report({ targetType, targetID, reason, ...(note ? { note } : {}) });
    setSent(true);
  };

  let body;
  if (session.status === "signedOut")
    body = (
      <p className={styles.text}>
        <SignInLink /> to report this.
      </p>
    );
  else if (session.status === "loading") body = <p className={styles.text}>Checking your sign-in.</p>;
  else if (sent)
    body = (
      <p className={styles.text} role="status">
        Thanks. We'll take a look.
      </p>
    );
  else
    body = (
      <Composer
        fields={NOTE}
        submitLabel="Send report"
        isEmpty={() => !isReason(reason)}
        onSubmit={send}
        onCancel={close}
        before={<SelectField label="Reason" value={reason} onChange={setReason} options={REASON_OPTIONS} />}
      />
    );

  return (
    <span className={styles.wrap}>
      <button type="button" className={`${buttons.link} ${styles.trigger}`} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        Report
      </button>
      {open ? (
        <div role="dialog" aria-label="Report" className={styles.panel}>
          {body}
        </div>
      ) : null}
    </span>
  );
}

export default ReportDialog;
