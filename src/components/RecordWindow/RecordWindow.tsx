import type { ReactNode } from "react";
import styles from "./RecordWindow.module.scss";

type WindowProps = { title?: ReactNode; className?: string; children: ReactNode };

export const RecordWindow = ({ title, className, children }: WindowProps) => (
  <section className={className ? `${styles.window} ${className}` : styles.window}>
    {title !== undefined && <header className={styles.head}>{title}</header>}
    <dl className={styles.body}>{children}</dl>
  </section>
);

type RowProps = { label: ReactNode; children: ReactNode };

export const RecordRow = ({ label, children }: RowProps) => (
  <div className={styles.row}>
    <dt className={styles.label}>{label}</dt>
    <dd className={styles.value}>{children}</dd>
  </div>
);

export default RecordWindow;
