import { useRef, useState } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { ImportResponse } from "@/api/types";
import buttons from "@/styles/buttons.module.scss";
import { Field, fieldStyles } from "./Field";
import styles from "./ImportPanel.module.scss";

type Result = { lines: string[]; error?: string; imported?: string };

export function ImportPanel({ onImport }: { onImport(resp: ImportResponse): void }) {
  const api = useApi();
  const [text, setText] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function run() {
    if (inFlight.current) return;
    let node: unknown;
    try {
      node = JSON.parse(text);
    } catch {
      setResult({ lines: [], error: "That isn't valid JSON. Paste the whole export from ButteryAI." });
      return;
    }
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      setResult({ lines: [], error: "Paste one exported node. It starts with {." });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const resp = await api.importNode(node);
      const lines = [
        ...resp.rejected.map((r) => `${r.path}: ${r.message}`),
        ...resp.dropped.map((d) => `Not imported: ${d.path}`),
      ];
      const name = resp.manifest?.nodes[0]?.name;
      setResult({ lines, ...(name ? { imported: `Imported ${name}. Check the fields below.` } : {}) });
      onImport(resp);
    } catch (err) {
      setResult({ lines: [], error: errorMessage(err) });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      <h3 className={styles.title}>Import from ButteryAI</h3>
      <Field
        id="import-json"
        label="Exported node JSON"
        hint="In ButteryAI, export the node and paste the JSON here. Keys, headers and endpoints stay out of the listing."
        error={result?.error}
      >
        {(control) => (
          <textarea
            {...control}
            className={`${fieldStyles.textarea} ${fieldStyles.code}`}
            value={text}
            spellCheck={false}
            onChange={(e) => setText(e.target.value)}
          />
        )}
      </Field>
      <button
        type="button"
        className={`${buttons.ghost} ${buttons.small} ${styles.button}`}
        disabled={busy || text.trim() === ""}
        onClick={() => void run()}
      >
        {busy ? "Importing…" : "Import"}
      </button>
      {result && (result.imported || result.lines.length) ? (
        <div className={styles.result} role="status">
          {result.imported ? <p className={styles.ok}>{result.imported}</p> : null}
          {result.lines.length ? (
            <ul className={styles.lines}>
              {result.lines.map((line, i) => (
                <li key={`${i}-${line}`}>{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default ImportPanel;
