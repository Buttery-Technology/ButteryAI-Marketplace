import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import type { Comment, ListingDetail, Review } from "@/api/types";
import type { Resource } from "@/api/useResource";
import { Markdown } from "@/components/Markdown/Markdown";
import { RecordRow } from "@/components/RecordWindow/RecordWindow";
import { ReportButton } from "@/components/ReportButton/ReportButton";
import { formatDay } from "@/lib/facts";
import { profilePath } from "@/lib/routes";
import buttons from "@/styles/buttons.module.scss";
import styles from "./ListingActivity.module.scss";

type Props = { detail: Pick<Resource<ListingDetail>, "status" | "data" | "error" | "reload"> };

function Byline({ author, children }: { author: Review["author"]; children?: ReactNode }) {
  return (
    <p className={styles.byline}>
      <Link to={profilePath(author.handle)}>{author.displayName}</Link>
      {children}
    </p>
  );
}

function ReviewItem({ review }: { review: Review }) {
  const date = formatDay(review.createdAt);
  return (
    <li className={styles.item}>
      <Byline author={review.author}>
        {review.rating ? <span>Rated {review.rating} of 5</span> : null}
        {date ? <span>{date}</span> : null}
      </Byline>
      {review.whereUsed ? <p className={styles.where}>{review.whereUsed}</p> : null}
      <Markdown className={styles.text} source={review.howItWent} />
      <ReportButton targetType="review" targetID={review.id} />
    </li>
  );
}

function CommentItem({ comment, nested = false }: { comment: Comment; nested?: boolean }) {
  return (
    <li className={styles.item}>
      <Byline author={comment.author}>
        <span>{formatDay(comment.createdAt)}</span>
      </Byline>
      <Markdown className={styles.text} source={comment.body} />
      <ReportButton targetType="comment" targetID={comment.id} />
      {!nested && comment.replies?.length ? (
        <ul className={`${styles.items} ${styles.replies}`}>
          {comment.replies.map((r) => (
            <CommentItem key={r.id} comment={r} nested />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function ActivityRows({ detail }: Props) {
  const data = detail.data;
  const fallback = (empty: string) =>
    detail.status === "error" ? (
      <p className={styles.muted}>
        {errorMessage(detail.error)}{" "}
        <button type="button" className={buttons.link} onClick={detail.reload}>
          Try again
        </button>
      </p>
    ) : (
      <p className={styles.muted}>{data ? empty : "Loading."}</p>
    );
  const reviews = data?.reviews?.items ?? [];
  const comments = data?.comments?.items ?? [];

  return (
    <>
      <RecordRow label="Reviews">
        {reviews.length > 0 ? (
          <ul className={styles.items}>
            {reviews.map((r) => (
              <ReviewItem key={r.id} review={r} />
            ))}
          </ul>
        ) : (
          fallback("No reviews yet.")
        )}
      </RecordRow>
      <RecordRow label="Discussion">
        {comments.length > 0 ? (
          <ul className={styles.items}>
            {comments.map((c) => (
              <CommentItem key={c.id} comment={c} />
            ))}
          </ul>
        ) : (
          fallback("No comments yet.")
        )}
      </RecordRow>
    </>
  );
}

export default ActivityRows;
