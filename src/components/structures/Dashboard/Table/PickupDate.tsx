"use client";

import { useEffect } from "react";
import { type DateRange } from "react-day-picker";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";

import DateRangePicker from "@/components/ui/DateRangePicker";
import Stack from "@/components/ui/Stack";

import useDashboard from "@/hooks/useDashboard";
import useDelayed from "@/hooks/useDelayed";

import { useDashHourlyStore } from "@/store/useDashHourlyStore";
import { useDashProductionStore } from "@/store/useDashProductionStore";
import { useRangeSelected } from "@/store/useRangeSelected";

function PickupDate() {
  const t = useTranslations("dashboard.history");
  const { isRangeSelected, setDate, setIsRangeSelected, resetRange } = useRangeSelected(
    (state) => state
  );
  const { setIsDateFiltered } = useDashboard();
  const isRangeSelectedDelayed = useDelayed(isRangeSelected, 500);
  const { filterByDate: filterHourlies, reset: resetHourlies } = useDashHourlyStore();
  const { filterByDate: filterProductions, reset: resetProductions } = useDashProductionStore();

  useEffect(() => {
    resetRange();
    setIsRangeSelected(false);
  }, [resetRange, setIsRangeSelected]);

  function onFilterByDate(date: DateRange | undefined) {
    filterHourlies(date);
    filterProductions(date);
    setIsDateFiltered(true);
  }

  return (
    <Stack as="nav" alignItems="center">
      {isRangeSelectedDelayed ? (
        <button
          type="button"
          aria-label={t("clear_dates")}
          className={`hit-y relative flex size-9 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-sunken hover:text-ink ${isRangeSelected ? "animate-show-right" : "animate-hide-left"}`}
          onClick={() => {
            setDate(undefined);
            setIsRangeSelected(false);
            setIsDateFiltered(false);
            resetHourlies();
            resetProductions();
          }}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
      <DateRangePicker onDatesSelected={onFilterByDate} />
    </Stack>
  );
}

export default PickupDate;
