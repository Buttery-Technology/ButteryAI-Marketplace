import { useId, useState, type DependencyList, type ReactNode } from "react";
import { errorMessage } from "@/api/errors";
import type { Page } from "@/api/types";
import { useResource } from "@/api/useResource";
import { Pager } from "@/components/Pager/Pager";
import buttons from "@/styles/buttons.module.scss";
import styles from "./PagedSection.module.scss";

type Props<T> = {
  title: string;
  load(offset: number): Promise<Page<T>>;
  deps: DependencyList;
  empty: ReactNode;
  children(items: T[]): ReactNode;
};

export function PagedSection<T>({ title, load, deps, empty, children }: Props<T>) {
  const id = useId();
  const [offset, setOffset] = useState(0);
  const list = useResource(() => load(offset), [...deps, offset]);
  const page = list.data;
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      {list.status === "error" ? (
        <div className={styles.problem} role="alert">
          <p>{errorMessage(list.error)}</p>
          <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={list.reload}>
            Try again
          </button>
        </div>
      ) : null}
      {list.status === "loading" && !page ? <p className={styles.note}>Loading.</p> : null}
      {page && page.items.length === 0 && list.status === "ready" ? <div className={styles.note}>{empty}</div> : null}
      {page && page.items.length > 0 ? (
        <>
          {children(page.items)}
          <Pager offset={page.offset} limit={page.limit} total={page.total} hasMore={page.hasMore} onPage={setOffset} />
        </>
      ) : null}
    </section>
  );
}

export default PagedSection;
