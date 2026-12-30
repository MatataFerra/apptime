import { addMinutes, differenceInMinutes } from "date-fns";

const DAY_MINUTES = 24 * 60;
const DEFAULT_MINUTES = 8 * 60;

/** A shift on the clock for a day or more: most likely nobody finished it. */
export function leftRunning(start: string | Date | null | undefined, now: Date) {
  return !!start && differenceInMinutes(now, new Date(start)) >= DAY_MINUTES;
}

/**
 * When a shift left running probably finished: the user's usual length after
 * it started, or 8 hours when that isn't known (or is itself over a day).
 */
export function likelyFinish(start: string | Date, usualMinutes?: number | null) {
  const usual = usualMinutes && usualMinutes < DAY_MINUTES ? usualMinutes : DEFAULT_MINUTES;
  return addMinutes(new Date(start), usual);
}
