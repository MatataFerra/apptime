import { create } from "zustand";

import type { PreferencesPatch } from "@/server-actions/update-preferences";

type Rejected = Partial<Record<keyof PreferencesPatch, string>>;

/** The id of a number field, so "Save changes" can go to one that needs fixing. */
export function settingFieldId(setting: keyof PreferencesPatch) {
  return `setting-${setting}`;
}

/**
 * Settings changes not saved yet. Sections read their values through
 * usePreferences (saved config + this draft), and "Save changes" sends them
 * all in one request.
 */
export const usePreferencesDraft = create<{
  draft: PreferencesPatch;
  /** What was typed in a number field that can't be saved, by setting. */
  rejected: Rejected;
  /** Set by a language switch, which remounts Settings: keep the draft through it. */
  carryOver: boolean;
  stage: (patch: PreferencesPatch, saved: Record<string, unknown> | null | undefined) => void;
  /** Keeps a value out of the draft until it's fixed; `null` once it is. */
  reject: (setting: keyof PreferencesPatch, typed: string | null) => void;
  clear: () => void;
  setCarryOver: (carryOver: boolean) => void;
}>((set) => ({
  draft: {},
  rejected: {},
  carryOver: false,
  stage: (patch, saved) =>
    set((state) => {
      const draft: Record<string, unknown> = { ...state.draft };
      for (const [key, value] of Object.entries(patch)) {
        // Back to what's saved: nothing to save for that field.
        if ((saved?.[key] ?? null) === (value ?? null)) delete draft[key];
        else draft[key] = value;
      }
      return { draft: draft as PreferencesPatch };
    }),
  reject: (setting, typed) =>
    set((state) => {
      const rejected = { ...state.rejected };
      if (typed === null) delete rejected[setting];
      else rejected[setting] = typed;
      return { rejected };
    }),
  clear: () => set({ draft: {}, rejected: {} }),
  setCarryOver: (carryOver) => set({ carryOver }),
}));
