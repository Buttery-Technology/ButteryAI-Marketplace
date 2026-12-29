import { Link } from "react-router-dom";
import type { Review } from "@/api/types";
import { Markdown } from "@/components/Markdown/Markdown";
import { formatDay } from "@/lib/facts";
import { systemPath } from "@/lib/routes";
import styles from "./ReviewList.module.scss";

export function ReviewList({ reviews, label }: { reviews: Review[]; label?: string }) {
  return (
    <ul className={styles.list} aria-label={label}>
      {reviews.map((r) => {
        const date = formatDay(r.createdAt);
        return (
          <li key={r.id} className={styles.item}>
            <p className={styles.meta}>
              {r.rating ? <span>Rated {r.rating} of 5</span> : null}
              {date ? <span>{date}</span> : null}
              <Link to={systemPath(r.listingID)}>View the listing</Link>
            </p>
            {r.whereUsed ? <p className={styles.where}>{r.whereUsed}</p> : null}
            <Markdown className={styles.text} source={r.howItWent} />
          </li>
        );
      })}
    </ul>
  );
}

export default ReviewList;
