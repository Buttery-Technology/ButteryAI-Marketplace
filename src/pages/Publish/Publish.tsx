import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "@/api/client";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { PublishRequest, PublishResponse } from "@/api/types";
import { flashState } from "@/components/Flash/Flash";
import { Markdown } from "@/components/Markdown/Markdown";
import { Notice } from "@/components/Notice/Notice";
import { SignInLink } from "@/components/SignInLink/SignInLink";
import { CATEGORIES, categoryLabel } from "@/lib/categories";
import {
  draftToRequest,
  emptyDraft,
  importToDraft,
  kebab,
  LIMITS,
  PROVIDERS,
  slugify,
  validateDraft,
  type Draft,
  type DraftNode,
  type PublishMode,
} from "@/lib/publish";
import { systemPath } from "@/lib/routes";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useSession } from "@/session/SessionContext";
import buttons from "@/styles/buttons.module.scss";
import { Field, fieldStyles } from "./Field";
import { FineTuneFields } from "./FineTuneFields";
import { ImportPanel } from "./ImportPanel";
import { ListEditor, type Column } from "./ListEditor";
import styles from "./Publish.module.scss";

const TERMS_URL = "https://buttery.technology/terms";
const POLICY_URL = "https://buttery.technology/content-policy";
const NEEDS_FIX = errorMessage(new ApiError(422, "VALIDATION_FAILED", ""));
const MANIFEST_REJECTED = errorMessage(new ApiError(422, "MANIFEST_REJECTED", ""));
const SLUG_TAKEN = errorMessage(new ApiError(409, "SLUG_TAKEN", ""));

const KNOWLEDGE: readonly Column<"title" | "description" | "url">[] = [
  { key: "title", label: "Title" },
  { key: "description", label: "Description", multiline: true },
  { key: "url", label: "Link", placeholder: "https://" },
];
const ACTIONS: readonly Column<"name" | "description">[] = [
  { key: "name", label: "Name" },
  { key: "description", label: "What it does", multiline: true },
];
const EVALS: readonly Column<"name" | "description" | "result">[] = [
  { key: "name", label: "Name" },
  { key: "description", label: "What it checks", multiline: true },
  { key: "result", label: "Result", placeholder: "46 of 50 cases passed" },
];
const SOURCES: readonly Column<"name" | "license" | "url">[] = [
  { key: "name", label: "Name" },
  { key: "license", label: "License" },
  { key: "url", label: "Link", placeholder: "https://" },
];

type Alert = { message: string; lines: string[] };

function detailLines(err: unknown): string[] {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return [];
  return err.details.flatMap((d: unknown) => {
    if (!d || typeof d !== "object") return [];
    const { path, message } = d as { path?: unknown; message?: unknown };
    if (typeof message !== "string") return [];
    return [typeof path === "string" && path ? `${path}: ${message}` : message];
  });
}

type FormProps = {
  mode: PublishMode;
  initial: Draft;
  slug?: string;
  save(body: PublishRequest): Promise<PublishResponse>;
  onSaved(res: PublishResponse): void;
  onDelete?: () => Promise<void>;
};

export function ListingForm({ mode, initial, slug, save, onSaved, onDelete }: FormProps) {
  const api = useApi();
  const [draft, setDraft] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [takenSlug, setTakenSlug] = useState<string | null>(null);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [pending, setPending] = useState<"save" | "delete" | null>(null);
  const [ackDropped, setAckDropped] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [focusTick, setFocusTick] = useState(0);
  const busy = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const errors = useMemo(() => {
    const e = attempted ? validateDraft(draft, mode) : {};
    if (takenSlug !== null && draft.slug.trim() === takenSlug) e.slug = SLUG_TAKEN;
    return e;
  }, [attempted, draft, mode, takenSlug]);

  useEffect(() => {
    if (focusTick) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusTick]);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setNode = (patch: Partial<DraftNode>) => setDraft((d) => ({ ...d, node: { ...d.node, ...patch } }));
  const toggleCategory = (c: string) =>
    setDraft((d) => ({
      ...d,
      categories: d.categories.includes(c)
        ? d.categories.filter((x) => x !== c)
        : d.categories.length < LIMITS.categories
          ? [...d.categories, c]
          : d.categories,
    }));
  const addCustomCategory = () => {
    const c = kebab(customCategory);
    if (c && !draft.categories.includes(c)) toggleCategory(c);
    setCustomCategory("");
  };

  const submitLabel = mode === "create" ? "Publish" : "Save changes";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    setAttempted(true);
    setAlert(null);
    const local = validateDraft(draft, mode);
    if (Object.keys(local).length || (takenSlug !== null && draft.slug.trim() === takenSlug)) {
      setFocusTick((n) => n + 1);
      return;
    }
    const body = draftToRequest(draft, mode);
    busy.current = true;
    setPending("save");
    try {
      if (body.manifest) {
        const check = await api.validateManifest(body.manifest);
        if (check.rejected.length) {
          setAlert({ message: MANIFEST_REJECTED, lines: check.rejected.map((r) => `${r.path}: ${r.message}`) });
          return;
        }
        const dropped = check.dropped.map((d) => d.path);
        if (dropped.length && dropped.join("\n") !== ackDropped) {
          setAckDropped(dropped.join("\n"));
          setAlert({
            message: `Some configuration fields can't be saved and are left out. Select ${submitLabel} again to continue.`,
            lines: dropped.map((p) => `Not saved: ${p}`),
          });
          return;
        }
      }
      onSaved(await save(body));
    } catch (err) {
      if (err instanceof ApiError && err.code === "SLUG_TAKEN" && body.slug) {
        setTakenSlug(body.slug);
        setFocusTick((n) => n + 1);
      } else {
        setAlert({ message: errorMessage(err), lines: detailLines(err) });
      }
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function remove() {
    if (!onDelete || busy.current) return;
    if (!window.confirm("Delete this listing? It comes off the marketplace, and this can't be undone.")) return;
    busy.current = true;
    setPending("delete");
    setAlert(null);
    try {
      await onDelete();
    } catch (err) {
      setAlert({ message: errorMessage(err), lines: [] });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  const chips = [...CATEGORIES, ...draft.categories.filter((c) => !CATEGORIES.includes(c))];
  const atLimit = draft.categories.length >= LIMITS.categories;
  const shownAlert = alert ?? (attempted && Object.keys(errors).length ? { message: NEEDS_FIX, lines: [] } : null);
  const imported = [
    draft.node.features?.length ? `features ${draft.node.features.join(", ")}` : "",
    draft.node.categories?.length ? `categories ${draft.node.categories.join(", ")}` : "",
  ].filter(Boolean);

  return (
    <form ref={formRef} className={styles.form} noValidate onSubmit={(e) => void submit(e)}>
      <section className={styles.section}>
        <Field id="title" label="Name" error={errors.title}>
          {(control) => (
            <input {...control} className={fieldStyles.input} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
          )}
        </Field>

        {mode === "create" ? (
          <Field
            id="slug"
            label="Address"
            hint="Leave it blank to use the name. The address can't change after you publish."
            error={errors.slug}
          >
            {(control) => (
              <div className={styles.address}>
                <span className={styles.prefix}>/systems/</span>
                <input
                  {...control}
                  className={fieldStyles.input}
                  value={draft.slug}
                  placeholder={draft.title.trim() ? slugify(draft.title) : "your-system"}
                  spellCheck={false}
                  autoCapitalize="off"
                  onChange={(e) => set({ slug: e.target.value.toLowerCase() })}
                />
              </div>
            )}
          </Field>
        ) : slug ? (
          <div className={fieldStyles.field}>
            <span className={fieldStyles.label}>Address</span>
            <p className={styles.static}>
              <code>{systemPath(slug)}</code>
            </p>
            <p className={fieldStyles.hint}>The address stays the same after publishing.</p>
          </div>
        ) : null}

        <Field id="summary" label="Summary" hint="One sentence on what it does." error={errors.summary}>
          {(control) => (
            <input {...control} className={fieldStyles.input} value={draft.summary} onChange={(e) => set({ summary: e.target.value })} />
          )}
        </Field>

        <Field id="body" label="Description" hint="What it does, who it's for and how to use it. Markdown works here." error={errors.body}>
          {(control) => (
            <textarea
              {...control}
              className={`${fieldStyles.textarea} ${styles.tall}`}
              value={draft.body}
              onChange={(e) => set({ body: e.target.value })}
            />
          )}
        </Field>
        {draft.body.trim() ? (
          <div className={styles.preview} aria-label="Description preview" role="region">
            <p className={styles.previewLabel}>Preview</p>
            <Markdown source={draft.body} />
          </div>
        ) : null}

        <div className={fieldStyles.field} role="group" aria-labelledby="categories-label">
          <span className={fieldStyles.label} id="categories-label">
            Categories
          </span>
          <p className={fieldStyles.hint}>Pick up to {LIMITS.categories}.</p>
          <div className={styles.chips}>
            {chips.map((c) => {
              const on = draft.categories.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  className={styles.chip}
                  aria-pressed={on}
                  disabled={!on && atLimit}
                  onClick={() => toggleCategory(c)}
                >
                  {categoryLabel(c)}
                </button>
              );
            })}
          </div>
          <div className={styles.custom}>
            <label className={fieldStyles.srOnly} htmlFor="custom-category">
              Custom category
            </label>
            <input
              id="custom-category"
              className={fieldStyles.input}
              value={customCategory}
              placeholder="Add your own, like legal-ops"
              disabled={atLimit}
              onChange={(e) => setCustomCategory(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomCategory();
                }
              }}
            />
            <button
              type="button"
              className={`${buttons.ghost} ${buttons.small}`}
              disabled={atLimit || !kebab(customCategory)}
              onClick={addCustomCategory}
            >
              Add category
            </button>
          </div>
          {errors.categories ? <p className={fieldStyles.error}>{errors.categories}</p> : null}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Model configuration</h2>
        <p className={styles.lead}>What ButteryAI sets up when someone adds this system.</p>
        <ImportPanel onImport={(resp) => setDraft((d) => importToDraft(resp, d))} />
        <Field id="node-name" label="Node name" hint="Defaults to the listing name." error={errors["node.name"]}>
          {(control) => (
            <input
              {...control}
              className={fieldStyles.input}
              value={draft.node.name}
              placeholder={draft.title}
              onChange={(e) => setNode({ name: e.target.value })}
            />
          )}
        </Field>
        <Field id="node-description" label="Node description" error={errors["node.description"]}>
          {(control) => (
            <textarea
              {...control}
              className={`${fieldStyles.textarea} ${styles.short}`}
              value={draft.node.description}
              onChange={(e) => setNode({ description: e.target.value })}
            />
          )}
        </Field>
        <div className={styles.pair}>
          <Field id="node-provider" label="Provider" error={errors["node.provider"]}>
            {(control) => (
              <select
                {...control}
                className={fieldStyles.select}
                value={draft.node.provider}
                onChange={(e) => setNode({ provider: e.target.value as DraftNode["provider"] })}
              >
                <option value="">Choose a provider</option>
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="node-model" label="Model" error={errors["node.model"]}>
            {(control) => (
              <input
                {...control}
                className={fieldStyles.input}
                value={draft.node.model}
                placeholder="claude-sonnet-4-5"
                spellCheck={false}
                autoCapitalize="off"
                onChange={(e) => setNode({ model: e.target.value })}
              />
            )}
          </Field>
        </div>
        <Field id="node-instructions" label="System instructions" error={errors["node.systemInstructions"]}>
          {(control) => (
            <textarea
              {...control}
              className={`${fieldStyles.textarea} ${styles.tall}`}
              value={draft.node.systemInstructions}
              onChange={(e) => setNode({ systemInstructions: e.target.value })}
            />
          )}
        </Field>
        {imported.length ? <p className={fieldStyles.hint}>Also kept from ButteryAI: {imported.join("; ")}.</p> : null}
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Details</h2>
        <Field id="notes" label="Notes" hint="How to set it up and get good results. Markdown works here." error={errors.configurationNotes}>
          {(control) => (
            <textarea
              {...control}
              className={fieldStyles.textarea}
              value={draft.configurationNotes}
              onChange={(e) => set({ configurationNotes: e.target.value })}
            />
          )}
        </Field>
        <ListEditor
          id="knowledge"
          title="Knowledge"
          itemLabel="Knowledge item"
          hint="Documents and data the system draws on."
          columns={KNOWLEDGE}
          items={draft.knowledge}
          errors={errors}
          onChange={(knowledge) => set({ knowledge })}
        />
        <ListEditor
          id="actions"
          title="Actions"
          itemLabel="Action"
          hint="Actions are shown on the page and aren't installed."
          columns={ACTIONS}
          items={draft.actions}
          errors={errors}
          onChange={(actions) => set({ actions })}
        />
        <ListEditor
          id="evals"
          title="Evals"
          itemLabel="Eval"
          hint="How you scored it, in your own words."
          columns={EVALS}
          items={draft.evals}
          errors={errors}
          onChange={(evals) => set({ evals })}
        />
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Training data</h2>
        <Field id="training-description" label="About the training data" error={errors["trainingData.description"]}>
          {(control) => (
            <textarea
              {...control}
              className={`${fieldStyles.textarea} ${styles.short}`}
              value={draft.trainingData.description}
              onChange={(e) => {
                const description = e.target.value;
                setDraft((d) => ({ ...d, trainingData: { ...d.trainingData, description } }));
              }}
            />
          )}
        </Field>
        <ListEditor
          id="trainingData.sources"
          title="Sources"
          itemLabel="Source"
          columns={SOURCES}
          items={draft.trainingData.sources}
          errors={errors}
          onChange={(sources) => setDraft((d) => ({ ...d, trainingData: { ...d.trainingData, sources } }))}
        />
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Fine-tuning</h2>
        <FineTuneFields
          value={draft.fineTune}
          errors={errors}
          onChange={(patch) => setDraft((d) => ({ ...d, fineTune: { ...d.fineTune, ...patch } }))}
        />
      </section>

      <section className={styles.section}>
        <Field id="changelog" label="What changed" hint="Shown in the version history." error={errors.changelog}>
          {(control) => (
            <textarea
              {...control}
              className={`${fieldStyles.textarea} ${styles.short}`}
              value={draft.changelog}
              onChange={(e) => set({ changelog: e.target.value })}
            />
          )}
        </Field>
        <div className={fieldStyles.field}>
          <span className={fieldStyles.label}>Price</span>
          <p className={styles.static}>Free</p>
        </div>
      </section>

      <footer className={styles.footer}>
        {mode === "create" ? <p className={styles.note}>First listings are usually reviewed within a day.</p> : null}
        <p className={styles.note}>
          {mode === "create" ? "By publishing, you agree to the " : "By saving, you agree to the "}
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">
            Terms
          </a>{" "}
          and the{" "}
          <a href={POLICY_URL} target="_blank" rel="noopener noreferrer">
            Content policy
          </a>
          .
        </p>
        {shownAlert ? (
          <div className={styles.alert} role="alert">
            <p>{shownAlert.message}</p>
            {shownAlert.lines.length ? (
              <ul>
                {shownAlert.lines.map((line, i) => (
                  <li key={`${i}-${line}`}>{line}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <div className={styles.actions}>
          <button type="submit" className={buttons.primary} disabled={pending !== null}>
            {pending === "save" ? (mode === "create" ? "Publishing…" : "Saving…") : submitLabel}
          </button>
          {onDelete ? (
            <button type="button" className={`${buttons.link} ${styles.delete}`} disabled={pending !== null} onClick={() => void remove()}>
              {pending === "delete" ? "Deleting…" : "Delete listing"}
            </button>
          ) : null}
        </div>
      </footer>
    </form>
  );
}

export function Publish() {
  useDocumentTitle("Publish a system · ButteryAI Marketplace");
  const session = useSession();
  const api = useApi();
  const navigate = useNavigate();

  if (session.status === "loading") return null;
  if (session.status === "signedOut")
    return (
      <Notice title="Sign in to publish." actions={<SignInLink className={buttons.primary} />}>
        Publishing uses your ButteryAI account.
      </Notice>
    );
  if (!session.profile)
    return (
      <Notice
        title="Set up your marketplace profile first."
        actions={
          <Link className={buttons.primary} to="/me">
            Set up your profile
          </Link>
        }
      >
        Your profile is the name people see on your listings.
      </Notice>
    );
  if (session.profile.status === "suspended")
    return <Notice title="Your marketplace profile is suspended.">You can't publish while it's suspended.</Notice>;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Publish a system</h1>
        <p className={styles.lead}>Share a system you built in ButteryAI. People find it here and add it to their own ButteryAI.</p>
      </header>
      <ListingForm
        mode="create"
        initial={emptyDraft()}
        save={(body) => api.publish(body)}
        onSaved={({ listing }) =>
          navigate("/me", { state: flashState({ kind: "published", title: listing.title, status: listing.status }) })
        }
      />
    </div>
  );
}

export default Publish;
