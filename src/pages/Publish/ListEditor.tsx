import type { ReactNode } from "react";
import { LIMITS } from "@/lib/publish";
import buttons from "@/styles/buttons.module.scss";
import { Field, fieldStyles } from "./Field";
import styles from "./ListEditor.module.scss";

export type Column<K extends string> = { key: K; label: string; multiline?: boolean; placeholder?: string };

type Props<K extends string> = {
  id: string;
  title: string;
  itemLabel: string;
  hint?: ReactNode;
  columns: readonly Column<K>[];
  items: Record<K, string>[];
  errors: Record<string, string>;
  onChange(items: Record<K, string>[]): void;
};

export function ListEditor<K extends string>({ id, title, itemLabel, hint, columns, items, errors, onChange }: Props<K>) {
  const blankItem = () => Object.fromEntries(columns.map((c) => [c.key, ""])) as Record<K, string>;
  const update = (i: number, key: K, value: string) => onChange(items.map((item, j) => (j === i ? { ...item, [key]: value } : item)));
  const remove = (i: number) => onChange(items.filter((_, j) => j !== i));
  const full = items.length >= LIMITS.entries;

  return (
    <div className={styles.list}>
      <h3 className={styles.title} id={`${id}-title`}>
        {title}
      </h3>
      {hint ? <p className={fieldStyles.hint}>{hint}</p> : null}
      {errors[id] ? <p className={fieldStyles.error}>{errors[id]}</p> : null}
      {items.map((item, i) => (
        <div className={styles.row} key={i} role="group" aria-label={`${itemLabel} ${i + 1}`}>
          {columns.map((c) => {
            const fid = `${id}-${i}-${c.key}`;
            return (
              <Field
                key={c.key}
                id={fid}
                label={
                  <>
                    <span className={fieldStyles.srOnly}>{`${itemLabel} ${i + 1} `}</span>
                    {c.label}
                  </>
                }
                error={errors[`${id}.${i}.${c.key}`]}
              >
                {(control) =>
                  c.multiline ? (
                    <textarea
                      {...control}
                      className={`${fieldStyles.textarea} ${styles.short}`}
                      value={item[c.key]}
                      placeholder={c.placeholder}
                      onChange={(e) => update(i, c.key, e.target.value)}
                    />
                  ) : (
                    <input
                      {...control}
                      className={fieldStyles.input}
                      value={item[c.key]}
                      placeholder={c.placeholder}
                      onChange={(e) => update(i, c.key, e.target.value)}
                    />
                  )
                }
              </Field>
            );
          })}
          <button type="button" className={`${buttons.link} ${styles.remove}`} onClick={() => remove(i)}>
            Remove<span className={fieldStyles.srOnly}>{` ${itemLabel.toLowerCase()} ${i + 1}`}</span>
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${buttons.ghost} ${buttons.small} ${styles.add}`}
        disabled={full}
        onClick={() => onChange([...items, blankItem()])}
      >
        {`Add ${itemLabel.toLowerCase()}`}
      </button>
    </div>
  );
}

export default ListEditor;
