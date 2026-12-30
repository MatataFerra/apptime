import { format } from "date-fns";

import { datePattern } from "@/utils/helpers/dateFormats";
import useDateLocale from "@/hooks/useDateLocale";

/** "Fri 23 Oct, 8:00", as in a saved shift, or "–" for a missing or invalid date. */
function useShortDateTime() {
  const locale = useDateLocale();

  return function shortDateTime(date?: string | Date | null) {
    if (!date) return "–";
    const d = new Date(date);
    return isNaN(d.valueOf())
      ? "–"
      : format(d, datePattern(locale, "weekdayDayMonthTime"), { locale });
  };
}

export default useShortDateTime;
