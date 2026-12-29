import { Link, useParams } from "react-router-dom";
import { ApiError } from "@/api/client";
import { useApi } from "@/api/context";
import type { HFLookup } from "@/api/types";
import { useResource } from "@/api/useResource";
import { AddButton } from "@/components/AddButton/AddButton";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { FavoriteButton } from "@/components/FavoriteButton/FavoriteButton";
import { ListingConversation } from "@/components/ListingConversation/ListingConversation";
import { Notice } from "@/components/Notice/Notice";
import { RecordRow, RecordWindow } from "@/components/RecordWindow/RecordWindow";
import { ReportDialog } from "@/components/ReportDialog/ReportDialog";
import { ShareButton } from "@/components/ShareButton/ShareButton";
import { SpecialistMark } from "@/components/SpecialistMark/SpecialistMark";
import { categoryLabel, specialistForCategory } from "@/lib/categories";
import { config } from "@/lib/config";
import { formatCount, formatDay } from "@/lib/facts";
import { hfUrl, isHFRepoID } from "@/lib/hf";
import { hfPath, listingPath } from "@/lib/routes";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import buttons from "@/styles/buttons.module.scss";
import styles from "./HFModelDetail.module.scss";

const RELATIONS: Record<string, string> = {
  finetune: "Fine-tune",
  adapter: "Adapter",
  merge: "Merge",
  quantized: "Quantized",
};

function HFBody({ lookup }: { lookup: HFLookup }) {
  const api = useApi();
  const { info, listing } = lookup;
  const detail = useResource(() => api.getListing(listing.id), [api, listing.id]);
  useDocumentTitle(`${info.repoID} · ButteryAI Marketplace`);
  const href = hfUrl(info.repoID);
  const modified = info.lastModified ? formatDay(info.lastModified) : "";
  const checked = formatDay(info.fetchedAt);

  return (
    <main className={styles.page}>
      {info.stale ? (
        <p className={styles.banner} role="status">
          Information may be out of date
        </p>
      ) : null}
      <RecordWindow
        className={styles.window}
        title={
          <div className={styles.head}>
            <SpecialistMark className={styles.mark} name={specialistForCategory(listing.categories, listing.id)} size={44} />
            <div className={styles.titles}>
              <h1 className={styles.title}>{info.repoID}</h1>
              <p className={styles.byline}>
                <span>on Hugging Face</span>
                <span className={styles.badge}>Free</span>
              </p>
            </div>
            <div className={styles.actions}>
              {href ? (
                <a className={`${buttons.ghost} ${buttons.small}`} href={href} target="_blank" rel="noopener noreferrer">
                  Open on Hugging Face
                </a>
              ) : null}
              <AddButton listing={listing} live={config.appHandlerLive} />
              {detail.data ? (
                <FavoriteButton key={detail.data.id} listingID={detail.data.id} initial={detail.data.viewer?.favorited ?? false} />
              ) : null}
              <ShareButton title={listing.title} url={config.siteOrigin + listingPath(listing)} />
              <ReportDialog targetType="listing" targetID={listing.id} />
            </div>
          </div>
        }
      >
        {info.license ? <RecordRow label="License">{info.license}</RecordRow> : null}
        {info.gated ? <RecordRow label="Access">Gated</RecordRow> : null}
        {info.relation ? <RecordRow label="Relation">{RELATIONS[info.relation] ?? categoryLabel(info.relation)}</RecordRow> : null}
        {info.baseModels.length > 0 ? (
          <RecordRow label="Base models">
            <ul className={styles.list}>
              {info.baseModels.map((m) => (
                <li key={m}>{isHFRepoID(m) ? <Link to={hfPath(m)}>{m}</Link> : m}</li>
              ))}
            </ul>
          </RecordRow>
        ) : null}
        <RecordRow label="Downloads">{formatCount(info.downloads)}</RecordRow>
        <RecordRow label="Likes">{formatCount(info.likes)}</RecordRow>
        {modified ? <RecordRow label="Last modified">{modified}</RecordRow> : null}
        <RecordRow label="Pinned version">
          <code className={styles.sha}>{info.sha.slice(0, 12)}</code>
        </RecordRow>
        {checked ? <RecordRow label="Last checked">{checked}</RecordRow> : null}
        <RecordRow label="Price">Free</RecordRow>
        <RecordRow label="Scores">Not scored yet.</RecordRow>
        <RecordRow label="Deploy">Deploy from Hugging Face is coming</RecordRow>
        <ListingConversation detail={detail} />
      </RecordWindow>
    </main>
  );
}

export function HFModelDetail() {
  const api = useApi();
  const { owner = "", repo = "" } = useParams();
  const lookup = useResource(async () => {
    if (!isHFRepoID(`${owner}/${repo}`)) throw new ApiError(404, undefined, "Invalid repository");
    return api.getHF(owner, repo);
  }, [api, owner, repo]);

  if (lookup.data) return <HFBody lookup={lookup.data} />;
  if (lookup.status === "error") {
    const err = lookup.error;
    if (err instanceof ApiError && err.status === 404 && err.code === "HF_NOT_FOUND")
      return (
        <Notice
          title="That repository wasn't found on Hugging Face."
          actions={
            <Link className={buttons.primary} to="/">
              Browse the marketplace
            </Link>
          }
        >
          It may be private, renamed or missing.
        </Notice>
      );
    return <ErrorView error={err} onRetry={lookup.reload} />;
  }
  return <div className={styles.loading} aria-busy="true" />;
}

export default HFModelDetail;
