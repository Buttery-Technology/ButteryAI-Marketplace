import { useCallback, useEffect, useState, type DependencyList, type SetStateAction } from "react";

export type ResourceStatus = "loading" | "ready" | "error";

export type Resource<T> = {
  status: ResourceStatus;
  data?: T;
  error?: unknown;
  reload(): void;
  setData(next: SetStateAction<T | undefined>): void;
};

type State<T> = { status: ResourceStatus; data?: T; error?: unknown };

const sameDeps = (a: DependencyList, b: DependencyList) => a.length === b.length && a.every((d, i) => Object.is(d, b[i]));

export function useResource<T>(load: () => Promise<T>, deps: DependencyList): Resource<T> {
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  const [seenDeps, setSeenDeps] = useState(deps);
  if (!sameDeps(seenDeps, deps)) {
    setSeenDeps(deps);
    setState({ status: "loading" });
  }

  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ status: "ready", data }),
      (error: unknown) => live && setState((s) => ({ status: "error", data: s.data, error })),
    );
    return () => {
      live = false;
    };
  }, [...deps, nonce]);

  const reload = useCallback(() => {
    setState((s) => ({ status: "loading", data: s.data }));
    setNonce((n) => n + 1);
  }, []);

  const setData = useCallback((next: SetStateAction<T | undefined>) => {
    setState((s) => ({
      status: "ready",
      data: typeof next === "function" ? (next as (prev: T | undefined) => T | undefined)(s.data) : next,
    }));
  }, []);

  return { ...state, reload, setData };
}
