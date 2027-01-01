import type { ReactNode } from "react";
import styles from "./Notice.module.scss";

type Props = { title: string; children?: ReactNode; actions?: ReactNode; role?: "alert" | "status"; banner?: boolean };

export function Notice({ title, children, actions, role, banner }: Props) {
  const Title = banner ? "p" : "h1";
  return (
    <section className={banner ? styles.banner : styles.notice} role={role}>
      <Title className={styles.title}>{title}</Title>
      {children ? <p className={styles.body}>{children}</p> : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </section>
  );
}

export default Notice;
