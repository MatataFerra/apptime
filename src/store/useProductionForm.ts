import { create } from "zustand";
import { persist } from "zustand/middleware";

import { DRAFT_KEYS, draftStorage } from "@/store/draftStorage";

interface Production {
  values: {
    startDate?: string;
    finishDate?: string;
    itemValue?: string;
    itemQuantity?: string;
    isPublicHoliday?: boolean;
    publicHolidayWorked?: boolean;
    unpaidBreaks?: string;
    name?: string;
    /** null: the Settings currency */
    currency?: string | null;
    /** null: no employer */
    employerId?: number | null;
  };

  errors: {
    startDate: boolean;
    finishDate: boolean;
    itemValue: boolean;
    itemQuantity: boolean;
    startTime: boolean;
    finishTime: boolean;
    unpaidBreaks: boolean;
  };

  focus: {
    startDate: boolean;
    finishDate: boolean;
    itemValue: boolean;
    itemQuantity: boolean;
    startTime: boolean;
    finishTime: boolean;
    unpaidBreaks: boolean;
  };

  dialog: boolean;
  formError: boolean;

  setValues: (values: Partial<Production["values"]>) => void;
  setError: (error: keyof Production["errors"], value: boolean) => void;
  setFocus: (focus: keyof Production["focus"], value: boolean) => void;
  reset: () => void;

  setDialogState: (value: boolean) => void;
  setFormError: (value: boolean) => void;
}

export const useProductionForm = create<Production>()(
  persist(
    (set, get) => ({
      values: {
        startDate: "",
        finishDate: "",
        name: "",
        itemValue: "",
        itemQuantity: "",
        startTime: "",
        finishTime: "",
        isPublicHoliday: false,
        publicHolidayWorked: false,
        unpaidBreaks: "",
        currency: null,
        employerId: null,
      },

      errors: {
        startDate: false,
        finishDate: false,
        itemValue: false,
        itemQuantity: false,
        startTime: false,
        finishTime: false,
        unpaidBreaks: false,
      },

      focus: {
        startDate: false,
        finishDate: false,
        itemValue: false,
        itemQuantity: false,
        startTime: false,
        finishTime: false,
        unpaidBreaks: false,
      },

      dialog: false,
      formError: false,

      setValues: (values) => set({ values: { ...get().values, ...values } }),
      setError: (error, value) => set({ errors: { ...get().errors, [error]: value } }),
      setFocus: (focus, value) => set({ focus: { ...get().focus, [focus]: value } }),
      reset: () =>
        set({
          values: {
            startDate: "",
            finishDate: "",
            name: "",
            isPublicHoliday: false,
            itemQuantity: "",
            itemValue: "",
            publicHolidayWorked: false,
            unpaidBreaks: "",
          },
        }),

      setDialogState: (value) => set({ dialog: value }),
      setFormError: (value) => set({ formError: value }),
    }),
    {
      name: DRAFT_KEYS.PRODUCTION,
      storage: draftStorage<Pick<Production, "values">>(),
      partialize: ({ values }) => ({ values }),
    }
  )
);
