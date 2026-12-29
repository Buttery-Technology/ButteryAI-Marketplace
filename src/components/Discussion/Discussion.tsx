import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { Comment, Page } from "@/api/types";
import { Composer, ConfirmDelete, type ComposerField } from "@/components/Composer/Composer";
import { Markdown } from "@/components/Markdown/Markdown";
import { ReportDialog } from "@/components/ReportDialog/ReportDialog";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { profilePath } from "@/lib/routes";
import { formatDate } from "@/lib/sections";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Discussion.module.scss";

const PAGE_SIZE = 20;
const MAX_BODY = 2000;
const NEW_COMMENT: ComposerField[] = [{ name: "body", label: "Add a comment", max: MAX_BODY, multiline: true }];

const appendNew = (have: Comment[], more: Comment[]) => [...have, ...more.filter((c) => !have.some((h) => h.id === c.id))];

const without = (items: Comment[], id: string) =>
  items
    .filter((c) => c.id !== id)
    .map((c) => (c.replies?.some((r) => r.id === id) ? { ...c, replies: c.replies.filter((r) => r.id !== id) } : c));

type ItemProps = {
  comment: Comment;
  isReply: boolean;
  ownerHandle?: string;
  replying: boolean;
  onReply(id: string | null): void;
  onReplied(parentID: string, reply: Comment): void;
  onDeleted(id: string): void;
  listingID: string;
};

function CommentItem({ comment, isReply, ownerHandle, replying, onReply, onReplied, onDeleted, listingID }: ItemProps) {
  const api = useApi();
  const own = !!ownerHandle && comment.author.handle.toLowerCase() === ownerHandle.toLowerCase();
  const replies = comment.replies ?? [];
  return (
    <article className={styles.item}>
      <header className={styles.meta}>
        <Link to={profilePath(comment.author.handle)} className={styles.author}>
          {comment.author.displayName}
        </Link>
        <span>{formatDate(comment.createdAt)}</span>
      </header>
      <Markdown source={comment.body} className={styles.body} />
      <div className={styles.actions}>
        {!isReply && ownerHandle ? (
          <button type="button" className={buttons.link} onClick={() => onReply(replying ? null : comment.id)}>
            Reply
          </button>
        ) : null}
        {own ? (
          <ConfirmDelete
            prompt="Delete your comment?"
            confirmLabel="Delete comment"
            onConfirm={async () => {
              await api.deleteComment(comment.id);
              onDeleted(comment.id);
            }}
          />
        ) : (
          <ReportDialog targetType="comment" targetID={comment.id} />
        )}
      </div>
      {replies.length > 0 ? (
        <ul className={styles.replies} aria-label="Replies">
          {replies.map((r) => (
            <li key={r.id}>
              <CommentItem
                comment={r}
                isReply
                ownerHandle={ownerHandle}
                replying={false}
                onReply={onReply}
                onReplied={onReplied}
                onDeleted={onDeleted}
                listingID={listingID}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {replying ? (
        <div className={styles.replyForm}>
          <Composer
            fields={[{ name: "body", label: `Reply to ${comment.author.displayName}`, max: MAX_BODY, multiline: true }]}
            submitLabel="Post reply"
            onCancel={() => onReply(null)}
            onSubmit={async ({ body }) => {
              const reply = await api.postComment(listingID, { body, parentID: comment.id });
              onReplied(comment.id, reply);
              onReply(null);
            }}
          />
        </div>
      ) : null}
    </article>
  );
}

type Props = { listingID: string; initial?: Page<Comment> };

export function Discussion({ listingID, initial }: Props) {
  const api = useApi();
  const session = useSession();
  const [items, setItems] = useState<Comment[]>(initial?.items ?? []);
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false);
  const [loading, setLoading] = useState(!initial);
  const [loadFailure, setLoadFailure] = useState<{ err: unknown } | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setLoadFailure(null);
      try {
        const page = await api.listComments(listingID, { limit: PAGE_SIZE, offset });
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

  let composer: ReactNode = null;
  if (session.status === "signedOut")
    composer = (
      <p className={styles.prompt}>
        <SignInLink /> to join the discussion.
      </p>
    );
  else if (session.status === "signedIn" && !profile)
    composer = (
      <p className={styles.prompt}>
        <Link to="/me">Set up your profile</Link> to join the discussion.
      </p>
    );
  else if (profile)
    composer = (
      <Composer
        fields={NEW_COMMENT}
        submitLabel="Post comment"
        resetOnSuccess
        onSubmit={async ({ body }) => {
          const created = await api.postComment(listingID, { body });
          setItems((have) => [created, ...have.filter((c) => c.id !== created.id)]);
        }}
      />
    );

  return (
    <div className={styles.discussion}>
      {composer}
      {items.length > 0 ? (
        <ul className={styles.list} aria-label="Comments">
          {items.map((c) => (
            <li key={c.id}>
              <CommentItem
                comment={c}
                isReply={false}
                ownerHandle={profile?.handle}
                replying={replyTo === c.id}
                onReply={setReplyTo}
                onReplied={(parentID, reply) =>
                  setItems((have) => have.map((p) => (p.id === parentID ? { ...p, replies: [...(p.replies ?? []), reply] } : p)))
                }
                onDeleted={(id) => setItems((have) => without(have, id))}
                listingID={listingID}
              />
            </li>
          ))}
        </ul>
      ) : !loading && !loadFailure ? (
        <p className={styles.prompt}>No comments yet.</p>
      ) : null}
      {loading ? <p className={styles.prompt}>Loading comments.</p> : null}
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
          Load more comments
        </button>
      ) : null}
    </div>
  );
}

export default Discussion;
