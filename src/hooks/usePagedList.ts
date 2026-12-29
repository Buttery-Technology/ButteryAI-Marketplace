import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Page } from "@/api/types";

export type PageFetcher<T> = (query: { limit: number; offset: number }) => Promise<Page<T>>;

export type PagedList<T> = {
  items: T[];
  setItems: Dispatch<SetStateAction<T[]>>;
  hasMore: boolean;
  loading: boolean;
  failure: { err: unknown } | null;
  loadMore(): void;
  retry(): void;
};

export type PagedListOptions = { pageSize?: number };

const appendNew = <T extends { id: string }>(have: T[], more: T[]) => {
  const seen = new Set(have.map((i) => i.id.toLowerCase()));
  const fresh = more.filter((i) => {
    const key = i.id.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...have, ...fresh];
};

export function usePagedList<T extends { id: string }>(
  fetchPage: PageFetcher<T>,
  initial?: Page<T>,
  { pageSize = 20 }: PagedListOptions = {},
): PagedList<T> {
  const [items, setItems] = useState<T[]>(() => initial?.items ?? []);
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false);
  const [loading, setLoading] = useState(!initial);
  const [failure, setFailure] = useState<{ err: unknown } | null>(null);
  const fetchRef = useRef(fetchPage);
  const inFlight = useRef(false);

  useEffect(() => {
    fetchRef.current = fetchPage;
  });

  const load = (offset: number) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setFailure(null);
    fetchRef
      .current({ limit: pageSize, offset })
      .then(
        (page) => {
          setItems((have) => appendNew(have, page.items));
          setHasMore(page.hasMore);
        },
        (err: unknown) => setFailure({ err }),
      )
      .finally(() => {
        inFlight.current = false;
        setLoading(false);
      });
  };

  useEffect(() => {
    if (!initial) load(0);
  }, []);

  const next = () => load(items.length);
  return { items, setItems, hasMore, loading, failure, loadMore: next, retry: next };
}
