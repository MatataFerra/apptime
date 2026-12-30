/**
 * The last day a shift form takes, `yyyy-MM-dd`: the end of next year. It
 * only stops a mistyped year; a night shift on 31 December, or next week's
 * shifts planned in late December, have to fit.
 */
export function lastShiftDay(now = new Date()) {
  return `${now.getFullYear() + 1}-12-31`;
}
