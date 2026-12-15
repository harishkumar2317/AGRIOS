"use client";

import { useCallback, useRef } from "react";
import { ApiError } from "@/lib/api";
import { useMutation } from "@/hooks/use-api";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Thin wrapper around `useMutation` that also returns the *real* error message
 * from the failed call (the raw hook only keeps it in React state, which is
 * still stale inside the same event handler).
 */
export function useAction<Args extends unknown[], TResult>(
  fn: (...args: Args) => Promise<TResult>,
) {
  const lastError = useRef<string | null>(null);

  const capture = useCallback(
    async (...args: Args): Promise<TResult> => {
      try {
        return await fn(...args);
      } catch (err) {
        lastError.current =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unexpected error";
        throw err;
      }
    },
    [fn],
  );

  const mutation = useMutation(capture);

  const run = useCallback(
    async (...args: Args): Promise<ActionResult<TResult>> => {
      lastError.current = null;
      const result = await mutation.run(...args);
      if (result === null) {
        return { ok: false, error: lastError.current ?? "Unexpected error" };
      }
      return { ok: true, data: result };
    },
    [mutation],
  );

  return { run, pending: mutation.pending };
}
