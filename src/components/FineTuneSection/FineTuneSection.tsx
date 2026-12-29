import { Link } from "react-router-dom";
import type { BaseModel, FineTuneWeights } from "@/api/types";
import { hfUrl, isHFRepoID } from "@/lib/hf";
import { hfPath, modelPath } from "@/lib/routes";
import { providerLabel, RELATION_LABELS, type FineTune } from "@/lib/sections";
import styles from "./FineTuneSection.module.scss";

function Base({ base }: { base: BaseModel }) {
  if (base.source === "catalog")
    return (
      <Link to={modelPath(base.provider, base.modelId)}>
        {providerLabel(base.provider)} {base.modelId}
      </Link>
    );
  return isHFRepoID(base.hfRepo) ? <Link to={hfPath(base.hfRepo)}>{base.hfRepo}</Link> : <span>{base.hfRepo}</span>;
}

function Weights({ weights }: { weights?: FineTuneWeights }) {
  const href = weights?.shared ? hfUrl(weights.hfRepo) : null;
  if (!weights || !href) return <span className={styles.muted}>Weights are not shared</span>;
  return (
    <span className={styles.weights}>
      <a href={href} target="_blank" rel="nofollow noopener noreferrer">
        {weights.hfRepo} on Hugging Face
      </a>
      {weights.sha ? (
        <span className={styles.meta}>
          Pinned at <code className={styles.sha}>{weights.sha}</code>
        </span>
      ) : null}
      {weights.license ? <span className={styles.meta}>License: {weights.license}</span> : null}
      {weights.gated ? <span className={styles.label}>Gated</span> : null}
    </span>
  );
}

export function FineTuneSection({ fineTune }: { fineTune: FineTune }) {
  return (
    <dl className={styles.list}>
      {fineTune.baseModel ? (
        <div className={styles.item}>
          <dt>Base model</dt>
          <dd>
            <Base base={fineTune.baseModel} />
          </dd>
        </div>
      ) : null}
      {fineTune.relation ? (
        <div className={styles.item}>
          <dt>Relation</dt>
          <dd>{RELATION_LABELS[fineTune.relation] ?? fineTune.relation}</dd>
        </div>
      ) : null}
      <div className={styles.item}>
        <dt>Weights</dt>
        <dd>
          <Weights weights={fineTune.weights} />
        </dd>
      </div>
    </dl>
  );
}

export default FineTuneSection;
