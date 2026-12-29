import type { ReactNode } from "react";
import styles from "./Notice.module.scss";

type Props = { title: string; children?: ReactNode; actions?: ReactNode; role?: "alert" | "status" };

export function Notice({ title, children, actions, role }: Props) {
  return (
    <section className={styles.notice} role={role}>
      <h1 className={styles.title}>{title}</h1>
      {children ? <p className={styles.body}>{children}</p> : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </section>
  );
}

export default Notice;
