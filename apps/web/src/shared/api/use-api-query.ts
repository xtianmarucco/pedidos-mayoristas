import { useCallback, useEffect, useEffectEvent, useState } from "react";

import { isAbortError } from "./client";

export type QueryState<T> =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "success"; readonly data: T };

interface Settled<T> {
  readonly key: string;
  readonly state: QueryState<T>;
}

/**
 * Loads data with `load` whenever `key` changes (or `reload` is called), aborting the previous
 * request. The state is derived from the key of the last settled request, so a new key reads as
 * `loading` immediately without resetting state inside the effect.
 */
export function useApiQuery<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
): QueryState<T> & { readonly reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const requestKey = `${attempt}:${key}`;
  const runLoad = useEffectEvent(load);

  useEffect(() => {
    const controller = new AbortController();
    runLoad(controller.signal).then(
      (data) => setSettled({ key: requestKey, state: { status: "success", data } }),
      (error: unknown) => {
        if (!isAbortError(error)) {
          setSettled({ key: requestKey, state: { status: "error", error } });
        }
      },
    );
    return () => controller.abort();
  }, [requestKey]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const state: QueryState<T> = settled?.key === requestKey ? settled.state : { status: "loading" };
  return { ...state, reload };
}
