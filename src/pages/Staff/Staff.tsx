import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { Api } from "@/api/marketplace";
import type {
  ContentAction,
  ListingAction,
  ListingSummary,
  Page,
  ProfileAction,
  Report,
  StaffAction,
  StaffActionRequest,
} from "@/api/types";
import { useResource, type Resource } from "@/api/useResource";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { listingPath, profilePath, systemPath } from "@/lib/routes";
import {
  ACTION_LABELS,
  allowedActions,
  confirmText,
  doneText,
  formatWhen,
  notifyStaffQueueChanged,
  REASON_LABELS,
  reportHandle,
  TARGET_LABELS,
} from "@/lib/staff";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { NotFound } from "@/pages/NotFound/NotFound";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Staff.module.scss";

const TABS = [
  { id: "review", label: "In review" },
  { id: "held", label: "Hidden and removed" },
  { id: "reports", label: "Reports" },
  { id: "log", label: "Actions log" },
] as const;

type TabID = (typeof TABS)[number]["id"];

const NOTE_MAX = 500;

const body = <A extends string>(action: A, note?: string): StaffActionRequest<A> =>
  note ? { action, note } : { action };

type RowAction = {
  key: string;
  confirm: string | null;
  done: string | null;
  run: (note?: string) => Promise<unknown>;
};

export function Staff() {
  const session = useSession();
  if (session.status === "loading") return null;
  if (!session.isStaff) return <NotFound />;
  return <StaffDesk />;
}

function StaffDesk() {
  useDocumentTitle("Staff · ButteryAI Marketplace");
  const [tab, setTab] = useState<TabID>("review");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + TABS.length) % TABS.length;
    setTab(TABS[next].id);
    tabs.current[next]?.focus();
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Staff</h1>
      <div role="tablist" aria-label="Moderation" className={styles.tabs}>
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`staff-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`staff-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            className={styles.tab}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`staff-panel-${tab}`} aria-labelledby={`staff-tab-${tab}`} className={styles.panel}>
        {tab === "review" ? <ReviewQueue /> : tab === "held" ? <HeldQueue /> : tab === "reports" ? <Reports /> : <ActionsLog />}
      </div>
    </div>
  );
}

function ReviewQueue() {
  const api = useApi();
  const res = useResource(async () => api.staffListings({ status: "inReview" }), [api]);
  return (
    <PagedList res={res} empty="Nothing is waiting for review." keyOf={(l) => l.id}>
      {(l, locked) => <ListingRow listing={l} onChanged={res.reload} locked={locked} />}
    </PagedList>
  );
}

function HeldQueue() {
  const api = useApi();
  const hidden = useResource(async () => api.staffListings({ status: "hidden" }), [api]);
  const removed = useResource(async () => api.staffListings({ status: "removed" }), [api]);
  const changed = () => {
    hidden.reload();
    removed.reload();
  };
  return (
    <>
      <section className={styles.group} aria-labelledby="staff-hidden">
        <h2 id="staff-hidden" className={styles.groupTitle}>
          Hidden
        </h2>
        <PagedList res={hidden} empty="No hidden listings." keyOf={(l) => l.id}>
          {(l, locked) => <ListingRow listing={l} onChanged={changed} locked={locked} />}
        </PagedList>
      </section>
      <section className={styles.group} aria-labelledby="staff-removed">
        <h2 id="staff-removed" className={styles.groupTitle}>
          Removed
        </h2>
        <PagedList res={removed} empty="No removed listings." keyOf={(l) => l.id}>
          {(l, locked) => <ListingRow listing={l} onChanged={changed} locked={locked} />}
        </PagedList>
      </section>
    </>
  );
}

function Reports() {
  const api = useApi();
  const res = useResource(async () => api.staffReports({ status: "open" }), [api]);
  return (
    <PagedList res={res} empty="No open reports." keyOf={(r) => r.id}>
      {(r, locked) => <ReportRow report={r} onChanged={res.reload} locked={locked} />}
    </PagedList>
  );
}

function ActionsLog() {
  const api = useApi();
  const res = useResource(async () => api.staffActions(), [api]);
  return (
    <PagedList res={res} empty="No staff actions yet." keyOf={(a) => a.id}>
      {(a) => <LogRow entry={a} />}
    </PagedList>
  );
}

type PagedListProps<T> = {
  res: Resource<Page<T>>;
  empty: string;
  keyOf: (item: T) => string;
  children: (item: T, locked: boolean) => ReactNode;
};

function PagedList<T>({ res, empty, keyOf, children }: PagedListProps<T>) {
  if (!res.data) {
    if (res.status === "error") return <ErrorView error={res.error} onRetry={res.reload} />;
    return <p className={styles.quiet}>Loading…</p>;
  }
  const p = res.data;
  return (
    <>
      {res.status === "error" ? (
        <p className={styles.alert} role="alert">
          {errorMessage(res.error)}
        </p>
      ) : null}
      {p.items.length === 0 ? (
        <p className={styles.quiet}>{empty}</p>
      ) : (
        <ul className={styles.list}>
          {p.items.map((item) => (
            <li key={keyOf(item)} className={styles.item}>
              {children(item, res.status === "loading")}
            </li>
          ))}
        </ul>
      )}
      {p.hasMore ? <p className={styles.quiet}>{`Showing ${p.items.length} of ${p.total}.`}</p> : null}
    </>
  );
}

type RowProps = { onChanged: () => void; locked: boolean };

function ListingRow({ listing: l, onChanged, locked }: RowProps & { listing: ListingSummary }) {
  const api = useApi();
  const headingId = useId();
  const actions: RowAction[] = allowedActions("listing", l.status).map((a) => ({
    key: a,
    confirm: confirmText("listing", a),
    done: doneText("listing", a),
    run: (note) => api.actOnListing(l.id, body(a as ListingAction, note)),
  }));
  return (
    <article className={styles.row} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.rowTitle}>
        <Link to={listingPath(l)}>{l.title}</Link>
      </h3>
      <p className={styles.meta}>
        {l.publisher ? (
          <>
            <Link to={profilePath(l.publisher.handle)}>@{l.publisher.handle}</Link>
            <span aria-hidden="true"> · </span>
          </>
        ) : null}
        <span>{`Submitted ${formatWhen(l.createdAt)}`}</span>
      </p>
      <p className={styles.text}>{l.summary}</p>
      {actions.length ? <ActionBar actions={actions} onChanged={onChanged} locked={locked} /> : null}
    </article>
  );
}

function actOnTarget(
  api: Api,
  r: Report,
  handle: string | null,
  action: string,
  note?: string,
): Promise<{ status?: string }> {
  switch (r.targetType) {
    case "listing":
      return api.actOnListing(r.targetID, body(action as ListingAction, note));
    case "review":
      return api.actOnReview(r.targetID, body(action as ContentAction, note));
    case "comment":
      return api.actOnComment(r.targetID, body(action as ContentAction, note));
    case "profile":
      return handle ? api.actOnProfile(handle, body(action as ProfileAction, note)) : Promise.reject(new Error("no handle"));
  }
}

function ReportTarget({ report: r, handle }: { report: Report; handle: string | null }) {
  if (r.targetType === "listing")
    return <Link to={systemPath(r.targetID)}>{r.targetSummary || `Listing ${r.targetID}`}</Link>;
  if (handle) return <Link to={profilePath(handle)}>@{handle}</Link>;
  if (r.targetType !== "profile" && r.targetSummary) return <q>{r.targetSummary}</q>;
  return <code className={styles.id}>{r.targetID}</code>;
}

function ReportRow({ report: r, onChanged, locked }: RowProps & { report: Report }) {
  const api = useApi();
  const handle = reportHandle(r);
  const [targetStatus, setTargetStatus] = useState<string | undefined>();
  const targetActions: RowAction[] =
    r.targetType === "profile" && !handle
      ? []
      : allowedActions(r.targetType, targetStatus).map((a) => ({
          key: a,
          confirm: confirmText(r.targetType, a, handle ?? undefined),
          done: doneText(r.targetType, a),
          run: async (note) => {
            const updated = await actOnTarget(api, r, handle, a, note);
            if (typeof updated.status === "string") setTargetStatus(updated.status);
          },
        }));
  const reportActions: RowAction[] = (["resolve", "dismiss"] as const).map((a) => ({
    key: a,
    confirm: null,
    done: null,
    run: (note) => api.actOnReport(r.id, body(a, note)),
  }));
  const name = `Report on ${r.targetType}${r.targetSummary ? ` ${r.targetSummary}` : ""}`;
  return (
    <article className={styles.row} aria-label={name}>
      <p className={styles.meta}>
        <span className={styles.kind}>{TARGET_LABELS[r.targetType]}</span>
        <span aria-hidden="true"> · </span>
        <span>{REASON_LABELS[r.reason] ?? r.reason}</span>
        <span aria-hidden="true"> · </span>
        <span>{`Reported ${formatWhen(r.createdAt)}`}</span>
      </p>
      <h3 className={styles.rowTitle}>
        <ReportTarget report={r} handle={handle} />
      </h3>
      {r.note ? <p className={styles.text}>{r.note}</p> : null}
      <ActionBar actions={[...targetActions, ...reportActions]} onChanged={onChanged} locked={locked} />
    </article>
  );
}

function LogRow({ entry: a }: { entry: StaffAction }) {
  return (
    <div className={styles.log}>
      <p className={styles.meta}>
        <span>{formatWhen(a.createdAt)}</span>
        <span aria-hidden="true"> · </span>
        <span className={styles.kind}>{a.action}</span>
        <span aria-hidden="true"> · </span>
        <span>{a.targetType}</span>
      </p>
      <p className={styles.text}>
        {a.targetType === "listing" ? (
          <Link className={styles.id} to={systemPath(a.targetID)}>
            {a.targetID}
          </Link>
        ) : (
          <code className={styles.id}>{a.targetID}</code>
        )}
      </p>
      {a.note ? <p className={styles.text}>{a.note}</p> : null}
      <p className={styles.quiet}>
        By staff user <code className={styles.id}>{a.actorUserID}</code>
      </p>
    </div>
  );
}

function ActionBar({ actions, onChanged, locked }: RowProps & { actions: RowAction[] }) {
  const noteId = useId();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const busy = useRef(false);

  async function act(a: RowAction) {
    if (busy.current || locked) return;
    if (a.confirm && !window.confirm(a.confirm)) return;
    busy.current = true;
    setPending(a.key);
    setError(null);
    setDone(null);
    try {
      await a.run(note.trim() || undefined);
      setNote("");
      setDone(a.done);
      notifyStaffQueueChanged();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <div className={styles.actions}>
      <div className={styles.noteField}>
        <label htmlFor={noteId} className={styles.label}>
          Note
        </label>
        <textarea
          id={noteId}
          className={styles.note}
          rows={2}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional. It goes in the actions log."
        />
      </div>
      <div className={styles.buttons}>
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            className={`${buttons.ghost} ${buttons.small}${a.confirm ? ` ${styles.danger}` : ""}`}
            disabled={locked || pending !== null}
            onClick={() => void act(a)}
          >
            {ACTION_LABELS[a.key] ?? a.key}
          </button>
        ))}
      </div>
      {error ? (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      ) : null}
      {done ? (
        <p className={styles.done} role="status">
          {done}
        </p>
      ) : null}
    </div>
  );
}

export default Staff;
