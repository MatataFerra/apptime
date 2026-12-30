"use client";

import { useMemo, useState } from "react";

import { addDays, format } from "date-fns";

import {
  type BatchDay,
  type BatchError,
  buildBatchDays,
  findOverlaps,
  type Weekday,
  withDayTimes,
} from "@/utils/helpers/batchShifts";
import { defaultFinish, needsDefaultFinish } from "@/utils/helpers/defaultFinish";
import { showField } from "@/utils/helpers/showField";
import useHourlyShifts from "@/hooks/useHourlyShifts";
import useProductionShifts from "@/hooks/useProductionShifts";

const WORK_WEEK: Weekday[] = [1, 2, 3, 4, 5];

/** The part of a batch draft this hook types in. */
export type ScheduleDraft = {
  start: string;
  finish: string;
  until: string;
  weekdays: Weekday[];
  times: Record<string, { start: string; finish: string }>;
  left: string[];
};

/** Where "Review" takes the user when there's nothing to save yet. */
export const WEEKDAYS_ID = "batch-weekdays";
export const PREVIEW_ID = "batch-preview";

/**
 * The dates of a batch: the first shift, the weekdays and "until", turned into
 * days. Days that run into a saved shift (hourly or production) are flagged,
 * and any other day can be left out.
 */
export function useBatchSchedule(saved?: ScheduleDraft) {
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();

  const [start, setStart] = useState(saved?.start ?? "");
  const [finish, setFinish] = useState(saved?.finish ?? "");
  const [until, setUntil] = useState(saved?.until ?? "");
  const [weekdays, setWeekdays] = useState<Weekday[]>(saved?.weekdays ?? WORK_WEEK);
  /** Tapped "Review" with something missing: from then on it's marked. */
  const [asked, setAsked] = useState(false);
  /** Hours changed for one day (`HH:mm`), e.g. a shorter Saturday, by day key. */
  const [times, setTimes] = useState<ScheduleDraft["times"]>(saved?.times ?? {});
  /** Days the user unticked in the preview. */
  const [left, setLeft] = useState<Set<string>>(() => new Set(saved?.left));

  const result = useMemo(
    () => buildBatchDays({ start, finish, until, weekdays }),
    [start, finish, until, weekdays]
  );
  const days = useMemo(
    () =>
      (result.ok ? result.days : []).map((day) => {
        const own = times[day.key];
        return (own && withDayTimes(day, own.start, own.finish)) || day;
      }),
    [result, times]
  );
  /** Days whose hours differ from the first shift's. */
  const edited = useMemo(
    () =>
      new Set(
        result.ok
          ? result.days
              .filter((day) => {
                const own = times[day.key];
                return own && withDayTimes(day, own.start, own.finish);
              })
              .map((day) => day.key)
          : []
      ),
    [result, times]
  );

  const clashes = useMemo(
    () => findOverlaps(days, [...(hourly ?? []), ...(production ?? [])]),
    [days, hourly, production]
  );

  const chosen = useMemo(
    () => days.filter((day) => !clashes.has(day.key) && !left.has(day.key)),
    [days, clashes, left]
  );

  // Only complain about a field once the user has filled the ones it depends on.
  const error: BatchError | "no_matching_days" | null = result.ok
    ? days.length === 0
      ? "no_matching_days"
      : null
    : start && finish && (until || result.error !== "invalid_until")
      ? result.error
      : null;

  const missing = {
    start: asked && !start,
    finish: asked && !finish,
    until: asked && !until,
  };
  const nothingChosen = asked && days.length > 0 && chosen.length === 0;

  /** True with days to save; if not, marks what's missing and goes to the first one. */
  function check() {
    if (chosen.length > 0) return true;
    setAsked(true);
    if (!start) showField("batch-start");
    else if (!finish || error === "finish_before_start" || error === "too_long")
      showField("batch-finish");
    else if (!until || error === "until_before_start" || error === "range_too_long")
      showField("batch-until");
    else showField(days.length === 0 ? WEEKDAYS_ID : PREVIEW_ID);
    return false;
  }

  function onStartChange(value: string) {
    setStart(value);
    // A shift rarely spans days: suggest a finish 8h later, same day.
    if (value && needsDefaultFinish(value, finish)) setFinish(defaultFinish(value));
    // A week ahead is the usual stretch; never before the first day.
    const day = value.slice(0, 10);
    if (day && (!until || until < day)) {
      setUntil(format(addDays(new Date(`${day}T00:00`), 6), "yyyy-MM-dd"));
    }
  }

  function toggleWeekday(day: Weekday) {
    setWeekdays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day]
    );
  }

  function toggleDay(key: string) {
    setLeft((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  /** Other hours for one day; finishing at or before the start means the next day. */
  function setDayTimes(key: string, start: string, finish: string) {
    setTimes((current) => ({ ...current, [key]: { start, finish } }));
  }

  /** Back to the first shift's hours. */
  function resetDayTimes(key: string) {
    setTimes((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function reset() {
    setAsked(false);
    setTimes({});
    setStart("");
    setFinish("");
    setUntil("");
    setWeekdays(WORK_WEEK);
    setLeft(new Set());
  }

  const draft: ScheduleDraft = { start, finish, until, weekdays, times, left: [...left] };

  return {
    draft,
    missing,
    nothingChosen,
    check,
    start,
    finish,
    until,
    weekdays,
    days,
    clashes,
    chosen,
    error,
    left,
    edited,
    onStartChange,
    setFinish,
    setUntil,
    toggleWeekday,
    toggleDay,
    setDayTimes,
    resetDayTimes,
    reset,
  };
}

export type BatchSchedule = ReturnType<typeof useBatchSchedule>;

/** The chosen days as the server actions take them. */
export function toShiftDates(days: BatchDay[]) {
  return days.map((day) => ({
    startDate: day.start.toString(),
    endDate: day.end.toString(),
  }));
}

/** A typed number, or 0 when empty, negative or not a number. */
export function toNumber(value: string) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
