import {
  addDays,
  differenceInMinutes,
  endOfMonth,
  endOfWeek,
  isWithinInterval,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";

import Pay from "@/services/Pay";
import ShiftService from "@/services/Shift";

import type { HourlyType, ProductionType } from "@/types";

type AnyShift = HourlyType | ProductionType;

/** One shift of a day, enough to name it: "Box Maker, 07:00–12:00, $125". */
export type DayShift = {
  kind: "hourly" | "production";
  /** Where it was logged: the Track clock, Fast charge, or Production. */
  source: "track" | "fast" | "production";
  name: string | null;
  start: Date;
  end: Date | null;
  earned: number;
  publicHoliday: boolean;
  /** Saved ahead of time: not worked yet, so not earned either. */
  planned: boolean;
};

export type DaySummary = {
  date: Date;
  /** Every shift that day, planned ones too: it's the height of the day's bar. */
  hourly: number;
  production: number;
  publicHoliday: boolean;
  /** Every shift that day, earliest first (two jobs the same day show up apart). */
  shifts: DayShift[];
};

export type PeriodSummary = {
  from: Date;
  to: Date;
  /** Before taxes. */
  earned: number;
  /** After each shift's own taxes; the same as `earned` when none has any. */
  net: number;
  minutes: number;
  shifts: number;
};

export type WeekSummary = PeriodSummary & {
  days: DaySummary[];
  /** The week's shifts still ahead, apart from what's earned. */
  planned: PeriodSummary;
};

const WEEK_STARTS_ON = { sunday: 0, monday: 1 } as const;

export function weekStartsOnIndex(value?: string | null): 0 | 1 {
  return WEEK_STARTS_ON[(value ?? "").toLowerCase() as keyof typeof WEEK_STARTS_ON] ?? 1;
}

function shiftDate(shift: AnyShift) {
  return new Date(shift.startDate);
}

/** Worked minutes of a closed shift; falls back to start/end when `amount` is missing. */
export function shiftMinutes(shift: AnyShift) {
  if (typeof shift.amount === "number" && shift.amount > 0) return shift.amount;
  if (!shift.endDate) return 0;
  const diff = differenceInMinutes(new Date(shift.endDate), new Date(shift.startDate));
  return diff > 0 ? diff : 0;
}

export function shiftEarnings(shift: AnyShift) {
  const value = new ShiftService(shift).calculateEarnings();
  return Number.isFinite(value) ? value : 0;
}

/**
 * A saved shift that hasn't finished yet: planned work, so no total counts
 * it as earned. One from the live clock counts from its start, since
 * rounding can put its finish a few minutes ahead.
 */
export function isPlanned(
  shift: Pick<AnyShift, "startDate" | "endDate"> & { source?: string | null },
  now = new Date()
) {
  const until = shift.source === "track" ? shift.startDate : shift.endDate || shift.startDate;
  return new Date(until).valueOf() > now.valueOf();
}

/** Which shifts a total covers: the worked ones, or (`planned`) those still ahead of `now`. */
type Scope = { now?: Date; planned?: boolean };

function closedIn<T extends AnyShift>(shifts: T[] | undefined | null, from: Date, to: Date) {
  return (shifts ?? []).filter((shift) => {
    const date = shiftDate(shift);
    return (
      shift.isClosed && !isNaN(date.valueOf()) && isWithinInterval(date, { start: from, end: to })
    );
  });
}

function inScope<T extends AnyShift>(shifts: T[], { now = new Date(), planned = false }: Scope) {
  return shifts.filter((shift) => isPlanned(shift, now) === planned);
}

/** Shifts worked between two dates; with `planned`, the ones saved but still ahead. */
export function summarizePeriod(
  hourly: HourlyType[] | undefined | null,
  production: ProductionType[] | undefined | null,
  from: Date,
  to: Date,
  scope: Scope = {}
): PeriodSummary {
  const shifts: AnyShift[] = inScope<AnyShift>(
    [...closedIn(hourly, from, to), ...closedIn(production, from, to)],
    scope
  );

  return shifts.reduce<PeriodSummary>(
    (acc, shift) => {
      const earned = shiftEarnings(shift);
      return {
        ...acc,
        earned: acc.earned + earned,
        net: acc.net + Pay.afterTax(earned, shift.taxes ?? []),
        minutes: acc.minutes + shiftMinutes(shift),
        shifts: acc.shifts + 1,
      };
    },
    { from, to, earned: 0, net: 0, minutes: 0, shifts: 0 }
  );
}

/** Days with at least one worked shift: two shifts the same day count once. */
export function countWorkedDays(
  hourly: HourlyType[] | undefined | null,
  production: ProductionType[] | undefined | null,
  from: Date,
  to: Date,
  scope: Scope = {}
) {
  const shifts: AnyShift[] = inScope<AnyShift>(
    [...closedIn(hourly, from, to), ...closedIn(production, from, to)],
    scope
  );
  return new Set(shifts.map((shift) => startOfDay(shiftDate(shift)).valueOf())).size;
}

/** Whether taxes take anything off, so showing the net adds something. */
export function hasTaxes({ earned, net }: Pick<PeriodSummary, "earned" | "net">) {
  return net < earned - 0.005;
}

/** The week containing `now`, with one entry per day split by shift type. */
export function summarizeWeek(
  hourly: HourlyType[] | undefined | null,
  production: ProductionType[] | undefined | null,
  { now = new Date(), weekStartsOn = 1 as 0 | 1 } = {}
): WeekSummary {
  const from = startOfWeek(now, { weekStartsOn });
  const to = endOfWeek(now, { weekStartsOn });
  const period = summarizePeriod(hourly, production, from, to, { now });
  const planned = summarizePeriod(hourly, production, from, to, { now, planned: true });

  const days: DaySummary[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i);
    const dayStart = startOfDay(date);
    const dayEnd = addDays(dayStart, 1);
    const dayLast = new Date(dayEnd.valueOf() - 1);
    const h = closedIn(hourly, dayStart, dayLast);
    const p = closedIn(production, dayStart, dayLast);

    const shifts: DayShift[] = [
      ...h.map((s) => ({ kind: "hourly" as const, shift: s })),
      ...p.map((s) => ({ kind: "production" as const, shift: s })),
    ]
      .map(({ kind, shift }) => ({
        kind,
        source:
          kind === "production"
            ? ("production" as const)
            : (shift as HourlyType).source === "fast"
              ? ("fast" as const)
              : ("track" as const),
        name: shift.name?.trim() || null,
        start: new Date(shift.startDate),
        end: shift.endDate ? new Date(shift.endDate) : null,
        earned: shiftEarnings(shift),
        publicHoliday: !!shift.isPublicHoliday,
        planned: isPlanned(shift, now),
      }))
      .sort((a, b) => a.start.valueOf() - b.start.valueOf());

    return {
      date,
      hourly: h.reduce((acc, s) => acc + shiftEarnings(s), 0),
      production: p.reduce((acc, s) => acc + shiftEarnings(s), 0),
      publicHoliday: [...h, ...p].some((s) => s.isPublicHoliday),
      shifts,
    };
  });

  return { ...period, days, planned };
}

export type MonthComparison = {
  current: PeriodSummary;
  /** Previous month, 1st up to today's day number. */
  previous: PeriodSummary;
  /** The whole previous month. */
  previousFull: PeriodSummary;
  /** Percent change vs the same days of the previous month; null when those days earned nothing. */
  change: number | null;
  /** This month so far as a percent of the whole previous month; null when it earned nothing. */
  shareOfPrevious: number | null;
};

/**
 * This month so far against the same stretch of last month
 * (1st to today's day number), so a month in progress isn't compared
 * with a full one.
 */
export function compareWithPreviousMonth(
  hourly: HourlyType[] | undefined | null,
  production: ProductionType[] | undefined | null,
  now = new Date()
): MonthComparison {
  const current = summarizePeriod(hourly, production, startOfMonth(now), now, { now });

  const prevStart = startOfMonth(subMonths(now, 1));
  const prevMonthEnd = endOfMonth(prevStart);
  const sameDay = addDays(prevStart, now.getDate() - 1);
  const prevEnd = new Date(
    Math.min(
      prevMonthEnd.valueOf(),
      sameDay.valueOf() + (now.valueOf() - startOfDay(now).valueOf())
    )
  );
  const previous = summarizePeriod(hourly, production, prevStart, prevEnd, { now });
  const previousFull = summarizePeriod(hourly, production, prevStart, prevMonthEnd, { now });

  const change =
    previous.earned > 0
      ? Math.round(((current.earned - previous.earned) / previous.earned) * 100)
      : null;
  const shareOfPrevious =
    previousFull.earned > 0 ? Math.round((current.earned / previousFull.earned) * 100) : null;

  return { current, previous, previousFull, change, shareOfPrevious };
}

/**
 * Typical length of a tracked hourly shift: the median of the last
 * `sample` closed shifts that have a duration. Null with fewer than 3.
 */
export function usualShiftMinutes(hourly: HourlyType[] | undefined | null, sample = 10) {
  const durations = (hourly ?? [])
    .filter((s) => s.isClosed)
    .sort((a, b) => shiftDate(a).valueOf() - shiftDate(b).valueOf())
    .slice(-sample)
    .map(shiftMinutes)
    .filter((m) => m > 0)
    .sort((a, b) => a - b);

  if (durations.length < 3) return null;

  const mid = Math.floor(durations.length / 2);
  return durations.length % 2
    ? durations[mid]
    : Math.round((durations[mid - 1] + durations[mid]) / 2);
}

/** Earnings of an open hourly shift up to `now`, with its own rate and breaks. */
export function runningShiftEarnings(
  shift: Partial<HourlyType> | null | undefined,
  now = new Date()
) {
  if (!shift?.startDate || !shift.hourValue) return 0;
  return ShiftService.calculateEarnings({
    hourValue: shift.hourValue,
    startDate: shift.startDate,
    endDate: now.toString(),
    unpaidBreaks: shift.unpaidBreaks ?? 0,
    isPublicHoliday: shift.isPublicHoliday ?? false,
  });
}

type MoneyFormat = { cents?: boolean; currency?: string; locale?: string };

/**
 * Money in a given ISO 4217 currency. With cents, the currency's own
 * minor units apply (USD 2, JPY 0); `cents: false` rounds to whole units.
 * `locale` sets the separators and symbol position ("en": $1,234.50,
 * "es": 1234,50 US$).
 */
export function formatMoney(
  value: number,
  { cents = true, currency = "USD", locale = "en-US" }: MoneyFormat = {}
) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    ...(cents ? {} : { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  }).format(value);
}

/** Short axis labels: $1.4K, €900. */
export function formatMoneyCompact(value: number, currency = "USD", locale = "en-US") {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * Width in px for a chart's money axis: room for the longest tick label
 * ("$12.5K", "12,5 mil US$"), whose length depends on the language.
 */
export function moneyAxisWidth(max: number, currency = "USD", locale = "en-US") {
  // The top tick is rounded up from the largest value.
  const label = formatMoneyCompact(Math.max(1, max) * 1.25, currency, locale);
  // ~6.5px per character at the 11px tick size, plus the tick's own margin.
  return Math.max(40, Math.ceil(label.length * 6.5) + 14);
}

/** "8.5h", "8,5h": decimals as the app's language writes them. */
export function formatHours(minutes: number, locale = "en", decimals = 1) {
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "hour",
    unitDisplay: "narrow",
    maximumFractionDigits: decimals,
  }).format(minutes / 60);
}

export type GoalPeriod = "week" | "month";

export type GoalProgress = {
  earned: number;
  goal: number;
  /** 0–1, capped at 1 for the bar. */
  ratio: number;
  remaining: number;
  reached: boolean;
};

/** How far `earned` is from `goal`. */
export function goalProgress(earned: number, goal: number): GoalProgress {
  const safeGoal = goal > 0 ? goal : 0;
  const ratio = safeGoal ? Math.min(1, Math.max(0, earned / safeGoal)) : 0;
  return {
    earned,
    goal: safeGoal,
    ratio,
    remaining: Math.max(0, Math.round((safeGoal - earned) * 100) / 100),
    reached: safeGoal > 0 && earned >= safeGoal,
  };
}

/** The current week or calendar month, as the goal on Home counts it. */
export function goalRange(
  period: GoalPeriod,
  { now = new Date(), weekStartsOn = 1 as 0 | 1 } = {}
) {
  return period === "month"
    ? { from: startOfMonth(now), to: endOfMonth(now) }
    : { from: startOfWeek(now, { weekStartsOn }), to: endOfWeek(now, { weekStartsOn }) };
}
