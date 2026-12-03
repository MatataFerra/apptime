import { useMemo } from "react";

import { parseISO } from "date-fns";

import DateHumanizer from "@/services/Date";

function useFormatAndAddTime({ date, time }: { date: string; time: string | undefined }) {
  const result = useMemo(() => {
    // `date` is "YYYY-MM-DD" from the form: parseISO reads it as a local day,
    // `new Date()` would read it as UTC midnight.
    const formatDate = new DateHumanizer("formatAndAddTime").humanizeDate(parseISO(date ?? ""), {
      time: time ?? "",
    });

    return formatDate;
  }, [date, time]);

  return result;
}

export default useFormatAndAddTime;
