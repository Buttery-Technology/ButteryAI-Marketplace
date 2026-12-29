import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useApi } from "@/api/context";
import type { ListingDetail } from "@/api/types";
import { useResource } from "@/api/useResource";
import { AddButton } from "@/components/AddButton/AddButton";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { FavoriteButton } from "@/components/FavoriteButton/FavoriteButton";
import { FineTuneSection } from "@/components/FineTuneSection/FineTuneSection";
import { Markdown } from "@/components/Markdown/Markdown";
import { RecordRow, RecordWindow } from "@/components/RecordWindow/RecordWindow";
import { ShareButton } from "@/components/ShareButton/ShareButton";
import { SpecialistMark } from "@/components/SpecialistMark/SpecialistMark";
import { specialistForCategory } from "@/lib/categories";
import { config } from "@/lib/config";
import { modelPath, profilePath, systemPath } from "@/lib/routes";
import { buildSections, formatDate, httpsHref, parseVersionParam, providerLabel, type SectionModel } from "@/lib/sections";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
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

function SectionBody({ section, detail, slug }: { section: SectionModel; detail: ListingDetail; slug: string }) {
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
    case "reviews": {
      const items = detail.reviews?.items ?? [];
      if (items.length === 0) return <p className={styles.muted}>No reviews yet.</p>;
      return (
        <ul className={styles.items}>
          {items.map((r) => (
            <li key={r.id}>
              <Link to={profilePath(r.author.handle)}>{r.author.displayName}</Link>
              {r.whereUsed ? <p className={styles.itemText}>{r.whereUsed}</p> : null}
              <Markdown source={r.howItWent} />
            </li>
          ))}
        </ul>
      );
    }
    case "discussion": {
      const items = detail.comments?.items ?? [];
      if (items.length === 0) return <p className={styles.muted}>No comments yet.</p>;
      return (
        <ul className={styles.items}>
          {items.map((c) => (
            <li key={c.id}>
              <Link to={profilePath(c.author.handle)}>{c.author.displayName}</Link>
              <Markdown source={c.body} />
            </li>
          ))}
        </ul>
      );
    }
    case "versions":
      return (
        <ul className={styles.items}>
          {section.versions.map((v) => (
            <li key={v.number}>
              <Link to={v.number === detail.currentVersion ? systemPath(slug) : `${systemPath(slug)}?version=${v.number}`}>
                Version {v.number}
              </Link>{" "}
              <span className={styles.itemMeta}>{formatDate(v.createdAt)}</span>
              {v.changelog ? <p className={styles.itemText}>{v.changelog}</p> : null}
            </li>
          ))}
        </ul>
      );
  }
}

export function SystemDetail() {
  const api = useApi();
  const slug = useParams().slug ?? "";
  const [params] = useSearchParams();
  const listing = useResource(() => api.getListing(slug), [api, slug]);
  const detail = listing.data;
  const wanted = parseVersionParam(params.get("version"));
  const other = detail && wanted !== null && wanted !== detail.version.number ? wanted : null;
  const otherVersion = useResource(
    () => (detail && other !== null ? api.getVersion(detail.id, other) : Promise.resolve(undefined)),
    [api, detail?.id, other],
  );
  useDocumentTitle(detail ? `${detail.title} · ButteryAI Marketplace` : "ButteryAI Marketplace");

  if (listing.status === "error") return <ErrorView error={listing.error} onRetry={listing.reload} />;
  if (!detail || (other !== null && otherVersion.status === "loading"))
    return <div className={styles.loading} aria-busy="true" />;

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
            <SectionBody section={s} detail={shown} slug={slug} />
          </RecordRow>
        ))}
      </RecordWindow>
    </div>
  );
}

export default SystemDetail;
