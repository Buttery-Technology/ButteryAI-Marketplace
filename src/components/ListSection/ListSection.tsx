import { useId, type ReactNode } from "react";
import styles from "./ListSection.module.scss";

export function ListSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export default ListSection;
