import type { ReactNode } from "react";
import { errorMessage } from "@/api/errors";
import type { PagedList } from "@/hooks/usePagedList";
import buttons from "@/styles/buttons.module.scss";
import styles from "./PagedFooter.module.scss";

type Props<T> = { list: PagedList<T>; empty: ReactNode; loadingText: string; moreLabel: string };

export function PagedFooter<T>({ list, empty, loadingText, moreLabel }: Props<T>) {
  const { items, loading, failure, hasMore } = list;
  return (
    <>
      {items.length === 0 && !loading && !failure ? <p className={styles.note}>{empty}</p> : null}
      {loading ? <p className={styles.note}>{loadingText}</p> : null}
      {failure ? (
        <p className={styles.error} role="alert">
          {errorMessage(failure.err)}{" "}
          <button type="button" className={buttons.link} onClick={list.retry}>
            Try again
          </button>
        </p>
      ) : null}
      {hasMore && !loading && !failure ? (
        <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={list.loadMore}>
          {moreLabel}
        </button>
      ) : null}
    </>
  );
}

export default PagedFooter;
