import { createJSONStorage } from "zustand/middleware";

/**
 * Half-typed shifts, kept for the browser tab: a reload (or the phone
 * dropping the page in the background) doesn't lose them.
 */
export const DRAFT_KEYS = {
  FAST_CHARGE: "draft-fast-charge",
  FAST_CHARGE_ITEMS: "draft-fast-charge-items",
  FAST_CHARGE_BATCH: "draft-fast-charge-batch",
  FAST_CHARGE_TAB: "draft-fast-charge-tab",
  PRODUCTION: "draft-production",
  PRODUCTION_ITEMS: "draft-production-items",
  PRODUCTION_BATCH: "draft-production-batch",
  PRODUCTION_TAB: "draft-production-tab",
} as const;

export function draftStorage<T>() {
  return createJSONStorage<T>(() => sessionStorage);
}

/** On sign out: the next person on this device doesn't get them. */
export function clearDrafts() {
  Object.values(DRAFT_KEYS).forEach((key) => sessionStorage.removeItem(key));
}
