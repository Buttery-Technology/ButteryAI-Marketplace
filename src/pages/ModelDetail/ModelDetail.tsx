import { useParams } from "react-router-dom";
import { useApi } from "@/api/context";
import { ApiError } from "@/api/client";
import type { ModelEntry } from "@/api/types";
import { useResource } from "@/api/useResource";
import { AddButton } from "@/components/AddButton/AddButton";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { FavoriteButton } from "@/components/FavoriteButton/FavoriteButton";
import { ListingConversation } from "@/components/ListingConversation/ListingConversation";
import { RecordRow, RecordWindow } from "@/components/RecordWindow/RecordWindow";
import { ReportDialog } from "@/components/ReportDialog/ReportDialog";
import { ShareButton } from "@/components/ShareButton/ShareButton";
import { SpecialistMark } from "@/components/SpecialistMark/SpecialistMark";
import { categoryLabel, specialistForCategory } from "@/lib/categories";
import { config } from "@/lib/config";
import { formatTokens } from "@/lib/facts";
import { listingPath } from "@/lib/routes";
import { providerLabel } from "@/lib/sections";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import styles from "./ModelDetail.module.scss";

const list = (items: string[]) => items.map(categoryLabel).join(", ");

function ModelBody({ entry }: { entry: ModelEntry }) {
  const api = useApi();
  const detail = useResource(() => api.getListing(entry.listing.id), [api, entry.listing.id]);
  useDocumentTitle(`${entry.name} · ButteryAI Marketplace`);
  const about = entry.listing.summary.trim();

  return (
    <div className={styles.page}>
      <RecordWindow
        className={styles.window}
        title={
          <div className={styles.head}>
            <SpecialistMark
              className={styles.mark}
              name={specialistForCategory(entry.categories, entry.listing.id)}
              size={44}
            />
            <div className={styles.titles}>
              <h1 className={styles.title}>{entry.name}</h1>
              <p className={styles.byline}>
                <span>{providerLabel(entry.provider)}</span>
              </p>
            </div>
            <div className={styles.actions}>
              {entry.addable ? <AddButton listing={entry.listing} live={config.appHandlerLive} /> : null}
              {detail.data ? (
                <FavoriteButton key={detail.data.id} listingID={detail.data.id} initial={detail.data.viewer?.favorited ?? false} />
              ) : null}
              <ShareButton title={entry.listing.title} url={config.siteOrigin + listingPath(entry.listing)} />
              <ReportDialog targetType="listing" targetID={entry.listing.id} />
            </div>
          </div>
        }
      >
        {about ? <RecordRow label="About">{about}</RecordRow> : null}
        <RecordRow label="Provider">{providerLabel(entry.provider)}</RecordRow>
        {entry.family ? <RecordRow label="Family">{entry.family}</RecordRow> : null}
        <RecordRow label="Tier">{categoryLabel(entry.tier)}</RecordRow>
        {entry.contextWindowSize ? <RecordRow label="Context window">{formatTokens(entry.contextWindowSize)}</RecordRow> : null}
        {entry.maxOutputTokens ? <RecordRow label="Output limit">{formatTokens(entry.maxOutputTokens)}</RecordRow> : null}
        {entry.querySupport.length > 0 ? <RecordRow label="Query support">{list(entry.querySupport)}</RecordRow> : null}
        {entry.categories.length > 0 ? <RecordRow label="Categories">{list(entry.categories)}</RecordRow> : null}
        <RecordRow label="Price">Uses ButteryAI credits</RecordRow>
        <RecordRow label="Scores">Not scored yet.</RecordRow>
        <ListingConversation detail={detail} />
      </RecordWindow>
    </div>
  );
}

export function ModelDetail() {
  const api = useApi();
  const { provider = "", "*": modelId = "" } = useParams();
  const entry = useResource(async () => {
    const found = (await api.listModels({ provider, modelId })).items.find(
      (m) => m.provider === provider && m.modelId === modelId,
    );
    if (!found) throw new ApiError(404, undefined, "Model not found");
    return found;
  }, [api, provider, modelId]);

  if (entry.data) return <ModelBody entry={entry.data} />;
  if (entry.status === "error") return <ErrorView error={entry.error} onRetry={entry.reload} />;
  return <div className={styles.loading} aria-busy="true" />;
}

export default ModelDetail;
