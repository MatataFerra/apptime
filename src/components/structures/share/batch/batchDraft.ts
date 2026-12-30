import { useEffect } from "react";

import type { ScheduleDraft } from "./useBatchSchedule";

/** Which tab was open and, in "Several days", what was typed. Both per browser tab. */
type BatchDraft = { schedule: ScheduleDraft };

/** The days left half-typed under `key`, or null. Only call it in the browser. */
export function readBatchDraft<T extends BatchDraft>(key: string): T | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return draft?.schedule ? draft : null;
  } catch {
    return null;
  }
}

export function clearBatchDraft(key: string) {
  sessionStorage.removeItem(key);
}

/** Keeps `draft` while there's `something` typed by hand; a prefilled rate alone isn't a draft. */
export function useKeepBatchDraft<T extends BatchDraft>(key: string, draft: T, something: boolean) {
  const json = something ? JSON.stringify(draft) : null;

  useEffect(() => {
    if (json) sessionStorage.setItem(key, json);
    else clearBatchDraft(key);
  }, [key, json]);
}
