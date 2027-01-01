import { useEffect, useState } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { FineTuneRelation } from "@/api/types";
import { useResource } from "@/api/useResource";
import { RELATIONS, type DraftFineTune } from "@/lib/publish";
import { Field, fieldStyles } from "./Field";
import styles from "./FineTuneFields.module.scss";

type Props = {
  value: DraftFineTune;
  errors: Record<string, string>;
  onChange(patch: Partial<DraftFineTune>): void;
};

const pickKey = (provider: string, modelId: string) => JSON.stringify([provider, modelId]);

function CatalogPicker({ provider, modelId, error, onPick }: {
  provider: string;
  modelId: string;
  error?: string;
  onPick(provider: string, modelId: string): void;
}) {
  const api = useApi();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const models = useResource(async () => api.listModels({ ...(query ? { q: query } : {}), limit: 20 }), [api, query]);
  const items = models.data?.items ?? [];
  const current = provider && modelId ? pickKey(provider, modelId) : "";
  const listed = items.some((m) => pickKey(m.provider, m.modelId) === current);

  return (
    <div className={styles.catalog}>
      <Field id="fineTune-search" label="Search the catalog">
        {(control) => (
          <input
            {...control}
            className={fieldStyles.input}
            type="search"
            value={search}
            placeholder="Llama, Qwen, Mistral…"
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
      </Field>
      <Field
        id="fineTune-baseModelId"
        label="Base model"
        error={error ?? (models.status === "error" ? errorMessage(models.error) : undefined)}
      >
        {(control) => (
          <select
            {...control}
            className={fieldStyles.select}
            value={current}
            onChange={(e) => {
              if (!e.target.value) return onPick("", "");
              const [p, m] = JSON.parse(e.target.value) as [string, string];
              onPick(p, m);
            }}
          >
            <option value="">{models.status === "loading" ? "Loading models…" : "Choose a base model"}</option>
            {current && !listed ? <option value={current}>{`${modelId} (${provider})`}</option> : null}
            {items.map((m) => (
              <option key={pickKey(m.provider, m.modelId)} value={pickKey(m.provider, m.modelId)}>
                {`${m.name} (${m.provider})`}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );
}

export function FineTuneFields({ value, errors, onChange }: Props) {
  return (
    <div className={styles.fineTune}>
      <fieldset className={fieldStyles.radios}>
        <legend>Is it fine-tuned?</legend>
        <label>
          <input type="radio" name="fineTuned" checked={value.fineTuned === true} onChange={() => onChange({ fineTuned: true })} />
          Yes, it's fine-tuned
        </label>
        <label>
          <input type="radio" name="fineTuned" checked={value.fineTuned === false} onChange={() => onChange({ fineTuned: false })} />
          No, it uses the model as it ships
        </label>
      </fieldset>

      {value.fineTuned ? (
        <div className={styles.details}>
          <fieldset className={fieldStyles.radios}>
            <legend>Base model</legend>
            <label>
              <input
                type="radio"
                name="baseSource"
                checked={value.baseSource === "catalog"}
                onChange={() => onChange({ baseSource: "catalog" })}
              />
              From the catalog
            </label>
            <label>
              <input type="radio" name="baseSource" checked={value.baseSource === "hf"} onChange={() => onChange({ baseSource: "hf" })} />
              A Hugging Face repo
            </label>
          </fieldset>

          {value.baseSource === "catalog" ? (
            <CatalogPicker
              provider={value.baseProvider}
              modelId={value.baseModelId}
              error={errors["fineTune.baseModelId"]}
              onPick={(baseProvider, baseModelId) => onChange({ baseProvider, baseModelId })}
            />
          ) : (
            <Field id="fineTune-baseHfRepo" label="Hugging Face repo id" error={errors["fineTune.baseHfRepo"]}>
              {(control) => (
                <input
                  {...control}
                  className={fieldStyles.input}
                  value={value.baseHfRepo}
                  placeholder="owner/model"
                  spellCheck={false}
                  autoCapitalize="off"
                  onChange={(e) => onChange({ baseHfRepo: e.target.value })}
                />
              )}
            </Field>
          )}

          <Field id="fineTune-relation" label="How it relates">
            {(control) => (
              <select
                {...control}
                className={fieldStyles.select}
                value={value.relation}
                onChange={(e) => onChange({ relation: e.target.value as FineTuneRelation | "" })}
              >
                <option value="">Choose one</option>
                {RELATIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <fieldset className={fieldStyles.radios}>
            <legend>Share weights?</legend>
            <label>
              <input
                type="radio"
                name="weightsShared"
                checked={value.weightsShared}
                onChange={() => onChange({ weightsShared: true })}
              />
              Yes, on Hugging Face
            </label>
            <label>
              <input
                type="radio"
                name="weightsShared"
                checked={!value.weightsShared}
                onChange={() => onChange({ weightsShared: false })}
              />
              No
            </label>
          </fieldset>

          {value.weightsShared ? (
            <>
              <Field
                id="fineTune-weightsHfRepo"
                label="Weights repo id"
                hint="The license and access setting come from Hugging Face when you save."
                error={errors["fineTune.weightsHfRepo"]}
              >
                {(control) => (
                  <input
                    {...control}
                    className={fieldStyles.input}
                    value={value.weightsHfRepo}
                    placeholder="owner/model"
                    spellCheck={false}
                    autoCapitalize="off"
                    onChange={(e) => onChange({ weightsHfRepo: e.target.value })}
                  />
                )}
              </Field>
              {value.weightsLicense || value.weightsGated !== null ? (
                <dl className={styles.pinned}>
                  {value.weightsLicense ? (
                    <>
                      <dt>License</dt>
                      <dd>{value.weightsLicense}</dd>
                    </>
                  ) : null}
                  {value.weightsGated !== null ? (
                    <>
                      <dt>Access</dt>
                      <dd>{value.weightsGated ? "Gated on Hugging Face" : "Open on Hugging Face"}</dd>
                    </>
                  ) : null}
                </dl>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default FineTuneFields;
