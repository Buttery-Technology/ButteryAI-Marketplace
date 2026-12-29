import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Composer.module.scss";

export type ComposerField = { name: string; label: string; max: number; multiline?: boolean; initial?: string };
export type ComposerValues = Record<string, string>;

type Failure = { err: unknown } | null;

export const charCount = (s: string) => [...s.trim()].length;

const startValues = (fields: ComposerField[]): ComposerValues =>
  Object.fromEntries(fields.map((f) => [f.name, f.initial ?? ""]));

const trimmed = (values: ComposerValues): ComposerValues =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));

const allBlank = (values: ComposerValues) => Object.values(values).every((v) => v.trim() === "");

export function WriteError({ err }: { err: unknown }) {
  const message = errorMessage(err);
  if (err instanceof ApiError && err.code === "PROFILE_REQUIRED")
    return (
      <>
        {message} <Link to="/me">Set up your profile</Link>
      </>
    );
  return <>{message}</>;
}

function Counter({ id, used, max }: { id: string; used: number; max: number }) {
  const left = max - used;
  const n = Math.abs(left);
  const unit = n === 1 ? "character" : "characters";
  return (
    <span id={id} className={left < 0 ? `${styles.counter} ${styles.over}` : styles.counter}>
      {left >= 0 ? `${n} ${unit} left` : `${n} ${unit} over the limit`}
    </span>
  );
}

type SelectProps = {
  label: string;
  value: string;
  onChange(value: string): void;
  options: { value: string; label: string }[];
};

export function SelectField({ label, value, onChange, options }: SelectProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <select id={id} className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

type Props = {
  fields: ComposerField[];
  submitLabel: string;
  onSubmit(values: ComposerValues): Promise<void>;
  isEmpty?(values: ComposerValues): boolean;
  before?: ReactNode;
  onCancel?(): void;
  resetOnSuccess?: boolean;
};

export function Composer({ fields, submitLabel, onSubmit, isEmpty = allBlank, before, onCancel, resetOnSuccess }: Props) {
  const id = useId();
  const [values, setValues] = useState(() => startValues(fields));
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const over = fields.some((f) => charCount(values[f.name] ?? "") > f.max);
  const blocked = pending || over || isEmpty(values);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (blocked) return;
    setPending(true);
    setFailure(null);
    try {
      await onSubmit(trimmed(values));
      if (resetOnSuccess) setValues(startValues(fields));
    } catch (err) {
      setFailure({ err });
    } finally {
      setPending(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {before}
      {fields.map((f) => {
        const fieldID = `${id}-${f.name}`;
        const countID = `${fieldID}-count`;
        const common = {
          id: fieldID,
          className: f.multiline ? styles.textarea : styles.input,
          value: values[f.name] ?? "",
          "aria-describedby": countID,
          onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [f.name]: e.target.value })),
        };
        return (
          <div className={styles.field} key={f.name}>
            <label className={styles.label} htmlFor={fieldID}>
              {f.label}
            </label>
            {f.multiline ? <textarea rows={4} {...common} /> : <input type="text" {...common} />}
            <Counter id={countID} used={charCount(values[f.name] ?? "")} max={f.max} />
          </div>
        );
      })}
      {failure ? (
        <p className={styles.error} role="alert">
          <WriteError err={failure.err} />
        </p>
      ) : null}
      <div className={styles.actions}>
        <button type="submit" className={`${buttons.primary} ${buttons.small}`} disabled={blocked}>
          {submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className={buttons.link} onClick={onCancel} disabled={pending}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}

type ConfirmProps = { prompt: string; confirmLabel: string; onConfirm(): Promise<void> };

export function ConfirmDelete({ prompt, confirmLabel, onConfirm }: ConfirmProps) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  if (!asking)
    return (
      <button type="button" className={buttons.link} onClick={() => setAsking(true)}>
        Delete
      </button>
    );
  const confirm = async () => {
    setPending(true);
    setFailure(null);
    try {
      await onConfirm();
    } catch (err) {
      setFailure({ err });
      setPending(false);
    }
  };
  return (
    <span className={styles.confirm}>
      <span>{prompt}</span>
      <button type="button" className={`${buttons.link} ${styles.danger}`} onClick={confirm} disabled={pending}>
        {confirmLabel}
      </button>
      <button type="button" className={buttons.link} onClick={() => setAsking(false)} disabled={pending}>
        Keep it
      </button>
      {failure ? (
        <span className={styles.error} role="alert">
          {errorMessage(failure.err)}
        </span>
      ) : null}
    </span>
  );
}

export default Composer;
