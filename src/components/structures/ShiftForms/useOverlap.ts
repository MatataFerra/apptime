"use client";

import { format } from "date-fns";
import { useTranslations } from "next-intl";

import { findClash } from "@/utils/helpers/batchShifts";
import useDateLocale from "@/hooks/useDateLocale";
import useHourlyShifts from "@/hooks/useHourlyShifts";
import useProductionShifts from "@/hooks/useProductionShifts";

/**
 * Two jobs the same day are fine (Box Maker in the morning, Web Developer
 * at night), the same hours twice are not. The text naming the saved shift
 * these hours run into, or null when they're free (or not filled in yet).
 * The server checks again.
 */
function useOverlap(startDate: string, endDate: string) {
  const t = useTranslations("shift");
  const locale = useDateLocale();
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();

  // A finish before the start has its own message.
  if (!(new Date(startDate) < new Date(endDate))) return null;

  const clash = findClash({ startDate, endDate }, [...(hourly ?? []), ...(production ?? [])]);
  if (!clash) return null;

  return t("overlap_description", {
    name: clash.name || t("your_shift"),
    start: format(new Date(clash.startDate), "EEE d, p", { locale }),
    end: clash.endDate ? format(new Date(clash.endDate), "p", { locale }) : "…",
  });
}

export default useOverlap;
