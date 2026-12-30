/** A shift finished within a minute of starting it: tapped by mistake, not worked. */
export function underAMinute(start: string | Date | null | undefined, now: Date) {
  return !!start && now.valueOf() - new Date(start).valueOf() < 60_000;
}
