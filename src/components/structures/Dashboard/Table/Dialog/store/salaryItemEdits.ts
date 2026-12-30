import { create } from "zustand";

import type { SalaryItemInput } from "@/types";

import type { SalaryItemEdits } from "@/server-actions/edit-shift";
import { sameSalaryItem } from "@/store/useTaxOrContributionStore";

type RateChange = SalaryItemEdits["rateChanges"][number];

interface SalaryItemEditsStore extends Required<SalaryItemEdits> {
  markToRemove: (id: number) => void;
  restore: (id: number) => void;
  /** A new rate, for this shift only. */
  setRate: (change: RateChange) => void;
  clearRate: (id: number) => void;
  /** One the shift doesn't have yet. */
  addNew: (item: SalaryItemInput) => void;
  dropNew: (item: Pick<SalaryItemInput, "name" | "value">) => void;
  reset: () => void;
}

/** What the open edit form will change on a shift's taxes or contributions once saved. */
function createEditsStore() {
  return create<SalaryItemEditsStore>((set) => ({
    remove: [],
    rateChanges: [],
    add: [],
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
    addNew: ({ name, value, description }) =>
      set((state) => ({ add: [...state.add, { name, value, description }] })),
    dropNew: (item) => set((state) => ({ add: state.add.filter((i) => !sameSalaryItem(i, item)) })),
    reset: () => set({ remove: [], rateChanges: [], add: [] }),
  }));
}

export const useTaxEdits = createEditsStore();
export const useContributionEdits = createEditsStore();

/** Both at once: what to send when saving, whether there's anything, and how to drop it. */
export function useSalaryItemEdits() {
  const taxes = useTaxEdits();
  const contributions = useContributionEdits();
  const edits = [taxes, contributions];
  function toSend({ remove, rateChanges, add }: SalaryItemEditsStore) {
    return { remove, rateChanges, add };
  }

  return {
    taxes: toSend(taxes),
    contributions: toSend(contributions),
    changed: edits.some((e) => e.remove.length + e.rateChanges.length + e.add.length > 0),
    reset: () => edits.forEach((e) => e.reset()),
  };
}
