import { Link } from "react-router-dom";
import type { VersionRef } from "@/api/types";
import { formatDate } from "@/lib/sections";
import styles from "./VersionHistory.module.scss";

type Props = { versions: VersionRef[]; current: number; viewing: number };

export function VersionHistory({ versions, current, viewing }: Props) {
  const newestFirst = [...versions].sort((a, b) => b.number - a.number);
  return (
    <ol className={styles.list}>
      {newestFirst.map((v) => (
        <li key={v.number} className={styles.item}>
          <div className={styles.line}>
            <Link
              to={{ search: v.number === current ? "" : `?version=${v.number}` }}
              aria-current={v.number === viewing ? "page" : undefined}
              className={styles.link}
            >
              Version {v.number}
            </Link>
            {v.number === current ? <span className={styles.current}>Current</span> : null}
            <span className={styles.date}>{formatDate(v.createdAt)}</span>
          </div>
          {v.changelog ? <p className={styles.changelog}>{v.changelog}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export default VersionHistory;
