import { create } from "zustand";

import type { SalaryItemEdits } from "@/server-actions/edit-shift";

type RateChange = SalaryItemEdits["rateChanges"][number];

interface SalaryItemEditsStore extends SalaryItemEdits {
  markToRemove: (id: number) => void;
  restore: (id: number) => void;
  /** A new rate, for this shift only. */
  setRate: (change: RateChange) => void;
  clearRate: (id: number) => void;
  reset: () => void;
}

/** What the open edit form will change on a shift's taxes or contributions once saved. */
function createEditsStore() {
  return create<SalaryItemEditsStore>((set) => ({
    remove: [],
    rateChanges: [],
    markToRemove: (id) =>
      set((state) => ({
        remove: [...state.remove, id],
        rateChanges: state.rateChanges.filter((change) => change.id !== id),
      })),
    restore: (id) => set((state) => ({ remove: state.remove.filter((item) => item !== id) })),
    setRate: (change) =>
      set((state) => ({
        rateChanges: [...state.rateChanges.filter((c) => c.id !== change.id), change],
      })),
    clearRate: (id) =>
      set((state) => ({ rateChanges: state.rateChanges.filter((c) => c.id !== id) })),
    reset: () => set({ remove: [], rateChanges: [] }),
  }));
}

export const useTaxEdits = createEditsStore();
export const useContributionEdits = createEditsStore();

/** Both at once: what to send when saving, whether there's anything, and how to drop it. */
export function useSalaryItemEdits() {
  const taxes = useTaxEdits();
  const contributions = useContributionEdits();
  const edits = [taxes, contributions];

  return {
    taxes: { remove: taxes.remove, rateChanges: taxes.rateChanges },
    contributions: { remove: contributions.remove, rateChanges: contributions.rateChanges },
    changed: edits.some((e) => e.remove.length > 0 || e.rateChanges.length > 0),
    reset: () => edits.forEach((e) => e.reset()),
  };
}
