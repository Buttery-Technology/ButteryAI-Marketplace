import buttons from "@/styles/buttons.module.scss";
import styles from "./Pager.module.scss";

type Props = {
  offset: number;
  limit: number;
  total: number;
  hasMore: boolean;
  onPage(offset: number): void;
};

export function Pager({ offset, limit, total, hasMore, onPage }: Props) {
  if (offset === 0 && !hasMore) return null;
  const first = Math.min(offset + 1, total);
  const last = Math.min(offset + limit, total);
  return (
    <nav className={styles.pager} aria-label="Pages">
      {offset > 0 ? (
        <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={() => onPage(Math.max(0, offset - limit))}>
          Previous
        </button>
      ) : (
        <span aria-hidden="true" />
      )}
      <span className={styles.range}>{`${first} to ${last} of ${total}`}</span>
      {hasMore ? (
        <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={() => onPage(offset + limit)}>
          Next
        </button>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}

export default Pager;
