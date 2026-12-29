import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { Page, Review, ReviewRequest, Viewer } from "@/api/types";
import { Composer, ConfirmDelete, SelectField } from "@/components/Composer/Composer";
import { Markdown } from "@/components/Markdown/Markdown";
import { ReportDialog } from "@/components/ReportDialog/ReportDialog";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { profilePath } from "@/lib/routes";
import { formatDate } from "@/lib/sections";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Reviews.module.scss";

const PAGE_SIZE = 20;
const RATING_OPTIONS = [
  { value: "", label: "No rating" },
  ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} out of 5` })),
];

const sameID = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

const appendNew = (have: Review[], more: Review[]) => [...have, ...more.filter((r) => !have.some((h) => sameID(h.id, r.id)))];

type FormProps = { review?: Review; submitLabel: string; onSubmit(body: ReviewRequest): Promise<void>; onCancel?(): void };

function ReviewForm({ review, submitLabel, onSubmit, onCancel }: FormProps) {
  const [rating, setRating] = useState(review?.rating ? String(review.rating) : "");
  return (
    <Composer
      fields={[
        { name: "whereUsed", label: "Where did you use it", max: 300, initial: review?.whereUsed },
        { name: "howItWent", label: "How did it go", max: 4000, multiline: true, initial: review?.howItWent },
      ]}
      before={<SelectField label="Rating (optional)" value={rating} onChange={setRating} options={RATING_OPTIONS} />}
      isEmpty={(v) => rating === "" && !v.whereUsed.trim() && !v.howItWent.trim()}
      submitLabel={submitLabel}
      onCancel={onCancel}
      onSubmit={(v) =>
        onSubmit({ ...(rating ? { rating: Number(rating) } : {}), whereUsed: v.whereUsed, howItWent: v.howItWent })
      }
    />
  );
}

type ItemProps = { review: Review; own: boolean; onSaved(r: Review): void; onDeleted(): void };

function ReviewItem({ review, own, onSaved, onDeleted }: ItemProps) {
  const api = useApi();
  const [editing, setEditing] = useState(false);

  if (editing)
    return (
      <article className={styles.item}>
        <ReviewForm
          review={review}
          submitLabel="Save review"
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            onSaved(await api.putReview(review.id, body));
            setEditing(false);
          }}
        />
      </article>
    );

  return (
    <article className={styles.item}>
      <header className={styles.meta}>
        <Link to={profilePath(review.author.handle)} className={styles.author}>
          {review.author.displayName}
        </Link>
        <span>{formatDate(review.createdAt)}</span>
        {review.editedAt ? <span>Edited</span> : null}
      </header>
      {review.rating ? <p className={styles.rating}>Rated {review.rating} out of 5</p> : null}
      {review.whereUsed ? (
        <p className={styles.where}>
          <span className={styles.whereLabel}>Where used</span> <span>{review.whereUsed}</span>
        </p>
      ) : null}
      <Markdown source={review.howItWent} className={styles.body} />
      <div className={styles.actions}>
        {own ? (
          <>
            <button type="button" className={buttons.link} onClick={() => setEditing(true)}>
              Edit
            </button>
            <ConfirmDelete
              prompt="Delete your review?"
              confirmLabel="Delete review"
              onConfirm={async () => {
                await api.deleteReview(review.id);
                onDeleted();
              }}
            />
          </>
        ) : (
          <ReportDialog targetType="review" targetID={review.id} />
        )}
      </div>
    </article>
  );
}

type Props = { listingID: string; initial?: Page<Review>; viewer?: Viewer };

export function Reviews({ listingID, initial, viewer }: Props) {
  const api = useApi();
  const session = useSession();
  const [items, setItems] = useState<Review[]>(initial?.items ?? []);
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false);
  const [loading, setLoading] = useState(!initial);
  const [loadFailure, setLoadFailure] = useState<{ err: unknown } | null>(null);
  const [myID, setMyID] = useState(viewer?.myReviewID);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setLoadFailure(null);
      try {
        const page = await api.listReviews(listingID, { limit: PAGE_SIZE, offset });
        setItems((have) => (offset === 0 ? page.items : appendNew(have, page.items)));
        setHasMore(page.hasMore);
      } catch (err) {
        setLoadFailure({ err });
      } finally {
        setLoading(false);
      }
    },
    [api, listingID],
  );

  useEffect(() => {
    if (!initial) void load(0);
  }, [initial, load]);

  const profile = session.status === "signedIn" ? session.profile : undefined;
  const mine = items.find((r) => sameID(r.id, myID));

  let composer: ReactNode = null;
  if (session.status === "signedOut")
    composer = (
      <p className={styles.prompt}>
        <SignInLink /> to write a review.
      </p>
    );
  else if (session.status === "signedIn" && !viewer?.isPublisher) {
    if (!profile)
      composer = (
        <p className={styles.prompt}>
          <Link to="/me">Set up your profile</Link> to write a review.
        </p>
      );
    else if (myID && !mine) composer = <p className={styles.prompt}>You've reviewed this.</p>;
    else if (!myID)
      composer = (
        <ReviewForm
          submitLabel="Post review"
          onSubmit={async (body) => {
            const created = await api.postReview(listingID, body);
            setItems((have) => [created, ...have.filter((r) => !sameID(r.id, created.id))]);
            setMyID(created.id);
          }}
        />
      );
  }

  return (
    <div className={styles.reviews}>
      {composer}
      {items.length > 0 ? (
        <div className={styles.list}>
          {items.map((r) => (
            <ReviewItem
              key={r.id}
              review={r}
              own={sameID(r.id, myID)}
              onSaved={(saved) => setItems((have) => have.map((h) => (sameID(h.id, saved.id) ? saved : h)))}
              onDeleted={() => {
                setItems((have) => have.filter((h) => !sameID(h.id, r.id)));
                setMyID(undefined);
              }}
            />
          ))}
        </div>
      ) : !loading && !loadFailure ? (
        <p className={styles.prompt}>No reviews yet.</p>
      ) : null}
      {loading ? <p className={styles.prompt}>Loading reviews.</p> : null}
      {loadFailure ? (
        <p className={styles.error} role="alert">
          {errorMessage(loadFailure.err)}{" "}
          <button type="button" className={buttons.link} onClick={() => void load(items.length)}>
            Try again
          </button>
        </p>
      ) : null}
      {hasMore && !loading && !loadFailure ? (
        <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={() => void load(items.length)}>
          Load more reviews
        </button>
      ) : null}
    </div>
  );
}

export default Reviews;
