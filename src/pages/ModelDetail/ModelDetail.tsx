import { useParams } from "react-router-dom";
import { useApi } from "@/api/context";
import { ApiError } from "@/api/client";
import type { ListingSummary, ModelEntry } from "@/api/types";
import { useResource } from "@/api/useResource";
import { ErrorView } from "@/components/ErrorView/ErrorView";
import { ListingActions } from "@/components/ListingActions/ListingActions";
import { ActivityRows } from "@/components/ListingActivity/ListingActivity";
import { RecordRow, RecordWindow } from "@/components/RecordWindow/RecordWindow";
import { SpecialistMark } from "@/components/SpecialistMark/SpecialistMark";
import { categoryLabel, specialistForCategory } from "@/lib/categories";
import { config } from "@/lib/config";
import { formatTokens } from "@/lib/facts";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import buttons from "@/styles/buttons.module.scss";
import styles from "./ModelDetail.module.scss";

const APP_RELEASE_NOTE = "Coming in ButteryAI 1.2.8";

function AddControl({ listing }: { listing: ListingSummary }) {
  if (!config.appHandlerLive)
    return (
      <span className={styles.add}>
        <button type="button" className={`${buttons.primary} ${buttons.small}`} disabled>
          Add to ButteryAI
        </button>
        <span className={styles.note}>{APP_RELEASE_NOTE}</span>
      </span>
    );
  return (
    <a
      className={`${buttons.primary} ${buttons.small}`}
      href={`butteryai://marketplace/add?listing=${listing.id}&version=${listing.currentVersion}`}
    >
      Add to ButteryAI
    </a>
  );
}

const list = (items: string[]) => items.map(categoryLabel).join(", ");

function ModelBody({ entry }: { entry: ModelEntry }) {
  const api = useApi();
  const detail = useResource(() => api.getListing(entry.listing.id), [api, entry.listing.id]);
  useDocumentTitle(`${entry.name} · ButteryAI Marketplace`);
  const about = entry.listing.summary.trim();

  return (
    <main className={styles.page}>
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
                <span>{entry.provider}</span>
                <span className={styles.badge}>Free</span>
              </p>
            </div>
            <div className={styles.actions}>
              {entry.addable ? <AddControl listing={entry.listing} /> : null}
              <ListingActions listing={entry.listing} viewer={detail.data?.viewer} />
            </div>
          </div>
        }
      >
        {about ? <RecordRow label="About">{about}</RecordRow> : null}
        <RecordRow label="Provider">{entry.provider}</RecordRow>
        {entry.family ? <RecordRow label="Family">{entry.family}</RecordRow> : null}
        <RecordRow label="Tier">{categoryLabel(entry.tier)}</RecordRow>
        {entry.contextWindowSize ? <RecordRow label="Context window">{formatTokens(entry.contextWindowSize)}</RecordRow> : null}
        {entry.maxOutputTokens ? <RecordRow label="Output limit">{formatTokens(entry.maxOutputTokens)}</RecordRow> : null}
        {entry.querySupport.length > 0 ? <RecordRow label="Query support">{list(entry.querySupport)}</RecordRow> : null}
        {entry.categories.length > 0 ? <RecordRow label="Categories">{list(entry.categories)}</RecordRow> : null}
        <RecordRow label="Price">Free</RecordRow>
        <RecordRow label="Scores">Not scored yet.</RecordRow>
        <ActivityRows detail={detail} />
      </RecordWindow>
    </main>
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
