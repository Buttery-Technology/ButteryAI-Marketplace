import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useApi } from "@/api/context";
import { errorMessage } from "@/api/errors";
import type { ListingsQuery } from "@/api/types";
import { useResource, type Resource } from "@/api/useResource";
import { ListingGrid } from "@/components/ListingTile/ListingGrid";
import { Pager } from "@/components/Pager/Pager";
import { CATEGORIES, categoryLabel } from "@/lib/categories";
import buttons from "@/styles/buttons.module.scss";
import styles from "./Home.module.scss";

type Search = { q: string; category?: string; offset: number };

const searchQuery = ({ q, category, offset }: Search): ListingsQuery => ({
  ...(q ? { q } : {}),
  ...(category ? { category } : {}),
  sort: "popular",
  ...(offset > 0 ? { offset } : {}),
});

function Problem({ error, onRetry }: { error: unknown; onRetry(): void }) {
  return (
    <div className={styles.problem} role="alert">
      <p>{errorMessage(error)}</p>
      <button type="button" className={`${buttons.ghost} ${buttons.small}`} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Results({ search, onPage }: { search: Search; onPage(offset: number): void }) {
  const api = useApi();
  const results = useResource(() => api.listListings(searchQuery(search)), [api, search.q, search.category, search.offset]);
  const page = results.data;
  return (
    <Section title="Results">
      {results.status === "error" ? <Problem error={results.error} onRetry={results.reload} /> : null}
      {page && page.items.length === 0 && results.status === "ready" ? (
        <p className={styles.empty}>Nothing matches. Try another search or clear the category.</p>
      ) : null}
      {page && page.items.length > 0 ? (
        <>
          <ListingGrid listings={page.items} />
          <Pager offset={page.offset} limit={page.limit} total={page.total} hasMore={page.hasMore} onPage={onPage} />
        </>
      ) : null}
    </Section>
  );
}

const retryAll = (resources: Pick<Resource<unknown>, "status" | "reload">[]) => () => {
  for (const r of resources) if (r.status === "error") r.reload();
};

export function Home() {
  const api = useApi();
  const featured = useResource(() => api.listListings({ publisher: "buttery_team", sort: "popular", limit: 6 }), [api]);
  const newest = useResource(() => api.listListings({ kind: "system", sort: "newest", limit: 12 }), [api]);
  const models = useResource(() => api.listModels({ sort: "popular", limit: 12 }), [api]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState<Search>({ q: "", offset: 0 });
  const searching = search.q !== "" || search.category !== undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSearch({ q: draft.trim(), category: search.category, offset: 0 });
  };
  const toggleCategory = (slug: string) =>
    setSearch({ q: draft.trim(), category: search.category === slug ? undefined : slug, offset: 0 });

  const failed = [featured, newest, models].find((r) => r.status === "error");

  return (
    <>
      <header className={styles.hero}>
        <h1 className={styles.headline}>
          Publish your AI. <em>Use everyone else&apos;s.</em>
        </h1>
        <p className={styles.sub}>Share the AI systems you build in ButteryAI, or add one someone else made. Free.</p>
        <form className={styles.search} role="search" onSubmit={submit}>
          <input
            className={styles.input}
            type="search"
            name="q"
            value={draft}
            maxLength={80}
            placeholder="Search systems"
            aria-label="Search the marketplace"
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className={`${buttons.primary} ${buttons.small}`}>
            Search
          </button>
        </form>
        <div className={styles.chips} role="group" aria-label="Categories">
          {CATEGORIES.map((slug) => (
            <button
              key={slug}
              type="button"
              className={styles.chip}
              aria-pressed={search.category === slug}
              onClick={() => toggleCategory(slug)}
            >
              {categoryLabel(slug)}
            </button>
          ))}
        </div>
      </header>

      {searching ? (
        <Results search={search} onPage={(offset) => setSearch({ ...search, offset })} />
      ) : (
        <>
          {failed ? <Problem error={failed.error} onRetry={retryAll([featured, newest, models])} /> : null}
          {featured.data && featured.data.items.length > 0 ? (
            <Section title="Featured">
              <ListingGrid listings={featured.data.items} label="Featured" />
            </Section>
          ) : null}
          {newest.data && newest.data.items.length > 0 ? (
            <Section title="Newest">
              <ListingGrid listings={newest.data.items} label="Newest" />
            </Section>
          ) : null}
          {models.data && models.data.items.length > 0 ? (
            <Section title="Models">
              <ListingGrid listings={models.data.items.map((m) => m.listing)} label="Models" />
            </Section>
          ) : null}
        </>
      )}
    </>
  );
}

export default Home;
