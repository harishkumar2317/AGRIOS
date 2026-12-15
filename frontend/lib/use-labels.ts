"use client";

/**
 * Module-scoped bilingual labels.
 *
 * The global dictionary in `lib/i18n.tsx` covers navigation and common UI
 * vocabulary. Individual modules keep their own domain vocabulary close to the
 * code that uses it, which also keeps translation edits conflict-free.
 *
 *   const L = useLabels({
 *     en: { title: "Weather", ... },
 *     ta: { title: "வானிலை", ... },
 *   });
 */
import { useI18n } from "@/lib/i18n";
import type { Language } from "@/lib/types";

export type LocalisedDict<T> = Record<Language, T>;

export function useLabels<T extends Record<string, any>>(
  dict: LocalisedDict<T>,
): T & { language: Language } {
  const { language } = useI18n();
  return Object.assign({}, dict[language] ?? dict.en, { language }) as T & {
    language: Language;
  };
}

/** Translate a key from the global dictionary with a module fallback. */
export function useGlobalT() {
  const { t, language } = useI18n();
  return { t, language };
}
