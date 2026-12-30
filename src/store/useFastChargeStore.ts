import { create } from "zustand";
import { persist } from "zustand/middleware";

import { DRAFT_KEYS, draftStorage } from "@/store/draftStorage";

interface FastCharge {
  values: {
    startDate?: string;
    finishDate?: string;
    name?: string;
    hourValue?: string;
    startTime?: string;
    finishTime?: string;
    fastHoliday?: boolean;
    fastWorked?: boolean;
    unpaidBreaks?: string;
    /** null: the Settings currency */
    currency?: string | null;
    /** null: no employer */
    employerId?: number | null;
  };

  errors: {
    startDate: boolean;
    finishDate: boolean;
    hourValue: boolean;
    startTime: boolean;
    finishTime: boolean;
    unpaidBreaks: boolean;
  };

  focus: {
    startDate: boolean;
    finishDate: boolean;
    hourValue: boolean;
    startTime: boolean;
    finishTime: boolean;
    unpaidBreaks: boolean;
  };

  dialog: boolean;
  formError: boolean;

  setValues: (values: Partial<FastCharge["values"]>) => void;
  setError: (error: keyof FastCharge["errors"], value: boolean) => void;
  setFocus: (focus: keyof FastCharge["focus"], value: boolean) => void;
  reset: () => void;

  setDialogState: (value: boolean) => void;
  setFormError: (value: boolean) => void;
}

export const useFastChargeStore = create<FastCharge>()(
  persist(
    (set, get) => ({
      values: {
        startDate: "",
        finishDate: "",
        hourValue: "",
        name: "",
        startTime: "",
        finishTime: "",
        fastHoliday: false,
        fastWorked: false,
        unpaidBreaks: "",
        currency: null,
        employerId: null,
      },

      errors: {
        startDate: false,
        finishDate: false,
        hourValue: false,
        startTime: false,
        finishTime: false,
        unpaidBreaks: false,
      },

      focus: {
        startDate: false,
        finishDate: false,
        hourValue: false,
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
            hourValue: "",
            name: "",
            startTime: "",
            finishTime: "",
            fastHoliday: false,
            fastWorked: false,
            unpaidBreaks: "",
          },
        }),

      setDialogState: (value) => set({ dialog: value }),
      setFormError: (value) => set({ formError: value }),
    }),
    {
      name: DRAFT_KEYS.FAST_CHARGE,
      storage: draftStorage<Pick<FastCharge, "values">>(),
      partialize: ({ values }) => ({ values }),
    }
  )
);
