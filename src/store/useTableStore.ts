import { create } from "zustand";

type TableStore = {
  step: "info" | "edit";
  setStep: (step: "info" | "edit") => void;
  /** The open edit form has something that isn't saved. */
  unsaved: boolean;
  setUnsaved: (unsaved: boolean) => void;
  /** Where the user was going when the form asked about the unsaved changes. */
  leaving: "close" | "back" | null;
  setLeaving: (leaving: TableStore["leaving"]) => void;
};

export const useTableStore = create<TableStore>((set) => ({
  step: "info",
  setStep: (step) => set({ step, leaving: null }),
  unsaved: false,
  setUnsaved: (unsaved) => set({ unsaved }),
  leaving: null,
  setLeaving: (leaving) => set({ leaving }),
}));
