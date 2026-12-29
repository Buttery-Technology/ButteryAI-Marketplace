import type { ReactNode } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useApi } from "@/api/context";
import type { ListingDetail } from "@/api/types";
import { useResource } from "@/api/useResource";
import { AddButton } from "@/components/AddButton/AddButton";
import { Discussion } from "@/components/Discussion/Discussion";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { FavoriteButton } from "@/components/FavoriteButton/FavoriteButton";
import { FineTuneSection } from "@/components/FineTuneSection/FineTuneSection";
import { Markdown } from "@/components/Markdown/Markdown";
import { RecordRow, RecordWindow } from "@/components/RecordWindow/RecordWindow";
import { ReportDialog } from "@/components/ReportDialog/ReportDialog";
import { Reviews } from "@/components/Reviews/Reviews";
import { ShareButton } from "@/components/ShareButton/ShareButton";
import { SpecialistMark } from "@/components/SpecialistMark/SpecialistMark";
import { VersionHistory } from "@/components/VersionHistory/VersionHistory";
import { specialistForCategory } from "@/lib/categories";
import { config } from "@/lib/config";
import { listingPath, modelPath, profilePath, systemPath } from "@/lib/routes";
import { buildSections, httpsHref, parseVersionParam, providerLabel, type SectionId, type SectionModel } from "@/lib/sections";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { NotFound } from "@/pages/NotFound/NotFound";
import styles from "./SystemDetail.module.scss";

function ExternalLink({ href, children }: { href?: string; children: ReactNode }) {
  const safe = httpsHref(href);
  if (!safe) return <span>{children}</span>;
  return (
    <a href={safe} target="_blank" rel="nofollow noopener noreferrer ugc">
      {children}
    </a>
  );
}

const PER_VERSION: ReadonlySet<SectionId> = new Set(["model", "configuration", "knowledge", "actions", "evals", "trainingData", "fineTune"]);

function SectionBody({ section, detail }: { section: SectionModel; detail: ListingDetail }) {
  switch (section.id) {
    case "what":
      return section.body.trim() ? <Markdown source={section.body} /> : <p>{section.summary}</p>;
    case "model":
      return section.node ? (
        <Link to={modelPath(section.node.provider, section.node.model)}>
          {providerLabel(section.node.provider)} {section.node.model}
        </Link>
      ) : (
        <p className={styles.muted}>The publisher didn't say which model this uses.</p>
      );
    case "configuration":
      return (
        <div className={styles.stack}>
          {section.instructions.trim() ? (
            <details className={styles.details}>
              <summary>System instructions</summary>
              <pre className={styles.instructions}>{section.instructions}</pre>
            </details>
          ) : null}
          {section.notes.trim() ? <Markdown source={section.notes} /> : null}
        </div>
      );
    case "knowledge":
      return (
        <div className={styles.stack}>
          <ul className={styles.items}>
            {section.items.map((k, i) => (
              <li key={i}>
                <strong className={styles.itemName}>
                  <ExternalLink href={k.url}>{k.title}</ExternalLink>
                </strong>
                {k.description ? <p className={styles.itemText}>{k.description}</p> : null}
              </li>
            ))}
          </ul>
          <p className={styles.note}>Knowledge files are not included.</p>
        </div>
      );
    case "actions":
      return (
        <div className={styles.stack}>
          <ul className={styles.items}>
            {section.items.map((a, i) => (
              <li key={i}>
                <strong className={styles.itemName}>{a.name}</strong>
                {a.description ? <p className={styles.itemText}>{a.description}</p> : null}
              </li>
            ))}
          </ul>
          <p className={styles.note}>Actions aren't installed when you add this system.</p>
        </div>
      );
    case "evals":
      return (
        <div className={styles.stack}>
          <ul className={styles.items}>
            {section.items.map((e, i) => (
              <li key={i}>
                <strong className={styles.itemName}>{e.name}</strong>
                {e.description ? <p className={styles.itemText}>{e.description}</p> : null}
                {e.result ? <p className={styles.itemText}>Result: {e.result}</p> : null}
              </li>
            ))}
          </ul>
          <p className={styles.note}>Eval settings and results come from the publisher.</p>
        </div>
      );
    case "trainingData":
      return (
        <div className={styles.stack}>
          {section.description.trim() ? <p>{section.description}</p> : null}
          {section.sources.length > 0 ? (
            <ul className={styles.items}>
              {section.sources.map((s, i) => (
                <li key={i}>
                  <strong className={styles.itemName}>
                    <ExternalLink href={s.url}>{s.name}</ExternalLink>
                  </strong>
                  {s.license ? <span className={styles.itemMeta}>License: {s.license}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      );
    case "fineTune":
      return section.fineTune ? <FineTuneSection fineTune={section.fineTune} /> : null;
    case "scores":
      return <p className={styles.muted}>Not scored yet.</p>;
    case "reviews":
      return <Reviews key={detail.id} listingID={detail.id} initial={detail.reviews} viewer={detail.viewer} />;
    case "discussion":
      return <Discussion key={detail.id} listingID={detail.id} initial={detail.comments} />;
    case "versions":
      return <VersionHistory versions={section.versions} current={detail.currentVersion} viewing={detail.version.number} />;
  }
}

export function SystemDetail() {
  const api = useApi();
  const slug = useParams().slug ?? "";
  const [params] = useSearchParams();
  const listing = useResource(() => api.getListing(slug), [api, slug]);
  const detail = listing.data;
  const wanted = parseVersionParam(params.get("version"));
  const isSystem = detail?.kind === "system";
  const other = detail && isSystem && wanted !== null && wanted !== detail.version.number ? wanted : null;
  const otherVersion = useResource(
    () => (detail && other !== null ? api.getVersion(detail.id, other) : Promise.resolve(undefined)),
    [api, detail?.id, other],
  );
  useDocumentTitle(detail && isSystem ? `${detail.title} · ButteryAI Marketplace` : "ButteryAI Marketplace");

  if (listing.status === "error") return <ErrorView error={listing.error} onRetry={listing.reload} />;
  if (!detail) return <div className={styles.loading} aria-busy="true" />;
  if (!isSystem) {
    const target = listingPath(detail);
    return target.startsWith("/systems/") ? <NotFound /> : <Navigate to={target} replace />;
  }

  const pending = other !== null && otherVersion.status === "loading" ? other : null;
  const viewing = other !== null && otherVersion.data ? otherVersion.data : null;
  const shown = viewing ? { ...detail, version: viewing } : detail;
  const sections = buildSections(shown).filter((s) => s.visible);

  return (
    <div className={styles.page}>
      {viewing ? (
        <p className={styles.banner} role="status">
          You're viewing version {viewing.number}. <Link to={systemPath(slug)}>See the current version</Link>
        </p>
      ) : null}
      {other !== null && otherVersion.status === "error" ? (
        <p className={styles.banner} role="status">
          Version {other} isn't available. Showing the current version.
        </p>
      ) : null}
      <RecordWindow
        className={styles.window}
        title={
          <div className={styles.head}>
            <SpecialistMark name={specialistForCategory(detail.categories, detail.id)} className={styles.mark} />
            <div className={styles.titles}>
              <h1 className={styles.title}>{detail.title}</h1>
              <p className={styles.byline}>
                {detail.publisher ? (
                  <span>
                    by <Link to={profilePath(detail.publisher.handle)}>{detail.publisher.displayName}</Link>
                  </span>
                ) : null}
                <span className={styles.badge}>Free</span>
              </p>
            </div>
            <div className={styles.actions}>
              <AddButton listing={detail} live={config.appHandlerLive} />
              <FavoriteButton key={detail.id} listingID={detail.id} initial={detail.viewer?.favorited ?? false} />
              <ShareButton title={detail.title} url={config.siteOrigin + systemPath(detail.slug ?? detail.id)} />
              <ReportDialog targetType="listing" targetID={detail.id} />
            </div>
          </div>
        }
      >
        {sections.map((s) => (
          <RecordRow
            key={s.id}
            label={
              <span role="heading" aria-level={2} className={styles.sectionTitle}>
                {s.title}
              </span>
            }
          >
            {pending !== null && PER_VERSION.has(s.id) ? (
              <p className={styles.muted} aria-busy="true">
                Loading version {pending}…
              </p>
            ) : (
              <SectionBody section={s} detail={shown} />
            )}
          </RecordRow>
        ))}
      </RecordWindow>
    </div>
  );
}

export default SystemDetail;
