"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { farmApi } from "@/lib/api";
import type { Farm } from "@/lib/types";

interface FarmContextValue {
  farms: Farm[];
  loading: boolean;
  error: string | null;
  selectedFarm: Farm | null;
  selectedFarmId: number | null;
  selectFarm: (id: number) => void;
  reload: () => void;
}

const FarmContext = createContext<FarmContextValue | null>(null);
const STORAGE_KEY = "agrios.farmId";

/**
 * Holds the list of farms and the user's current selection.
 * Every module reads the selected farm from here so switching farms updates
 * the whole dashboard consistently.
 */
export function FarmProvider({ children }: { children: React.ReactNode }) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFarmId, setSelectedFarmId] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    farmApi
      .list()
      .then((list) => {
        if (cancelled) return;
        setFarms(list);
        setError(null);
        setSelectedFarmId((current) => {
          if (current !== null && list.some((farm) => farm.id === current)) return current;
          try {
            const stored = window.localStorage.getItem(STORAGE_KEY);
            const parsed = stored ? Number(stored) : NaN;
            if (!Number.isNaN(parsed) && list.some((farm) => farm.id === parsed)) {
              return parsed;
            }
          } catch {
            /* storage unavailable */
          }
          const fallback = list.find((farm) => farm.is_default) ?? list[0];
          return fallback ? fallback.id : null;
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load farms");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const selectFarm = useCallback((id: number) => {
    setSelectedFarmId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(id));
    } catch {
      /* ignore */
    }
  }, []);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const selectedFarm = useMemo(
    () => farms.find((farm) => farm.id === selectedFarmId) ?? null,
    [farms, selectedFarmId],
  );

  const value = useMemo(
    () => ({
      farms,
      loading,
      error,
      selectedFarm,
      selectedFarmId,
      selectFarm,
      reload,
    }),
    [farms, loading, error, selectedFarm, selectedFarmId, selectFarm, reload],
  );

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm(): FarmContextValue {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error("useFarm must be used inside <FarmProvider>");
  return ctx;
}
