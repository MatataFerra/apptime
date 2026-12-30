import { isValid } from "date-fns";
import { z } from "zod";

import { MAX_SHIFT_NAME } from "@/utils/constants";

/*
 * Limits for what a new shift may bring, shared by the one-shift actions,
 * the batches and Track. Server actions are public endpoints: the forms'
 * own checks don't apply to a request made by hand.
 */

/** Taxes, or contributions, on one shift. */
export const MAX_SALARY_ITEMS = 20;
const MAX_MONEY = 100_000;

export const DateString = z
  .string()
  .max(100)
  .refine((value) => isValid(new Date(value)), "invalid date");
export const ShiftName = z.string().max(MAX_SHIFT_NAME);
export const Money = z.number().min(0).max(MAX_MONEY);
export const Quantity = z.number().min(0).max(1_000_000);
/** Minutes; a shift can't be longer than a day. */
export const Breaks = z
  .number()
  .min(0)
  .max(24 * 60);
export const ShiftCurrency = z.string().max(8);

export const SalaryItemsInput = z
  .array(
    z.object({
      name: z.string().max(120),
      value: z.number().min(0).max(100),
      description: z
        .string()
        .max(500)
        .nullish()
        .transform((value) => value ?? null),
    })
  )
  .max(MAX_SALARY_ITEMS)
  // Only items with a name and a rate are saved.
  .transform((items) => items.filter((item) => item.name && item.value));

const NewShift = {
  startDate: DateString,
  endDate: DateString,
  name: ShiftName.nullish(),
  isPublicHoliday: z.boolean(),
  currency: ShiftCurrency.nullish(),
  /** Checked against its owner by ownEmployerId. */
  employerId: z.unknown().optional(),
  taxes: SalaryItemsInput,
  contributions: SalaryItemsInput,
};

export const HourlyShiftInput = z.object({
  ...NewShift,
  isWorked: z.boolean(),
  hourValue: Money,
  unpaidBreaks: Breaks,
});

export const ProductionShiftInput = z.object({
  ...NewShift,
  publicHolidayWorked: z.boolean(),
  itemValue: Money,
  itemQuantity: Quantity,
});

/** A shift started on the live clock. Its container and owner are the server's. */
export const TrackShiftInput = z.object({
  startDate: DateString,
  endDate: DateString.nullable(),
  name: ShiftName.nullable(),
  amount: Quantity.nullable(),
  notes: z.string().max(2000).nullable(),
  isClosed: z.boolean(),
  isPublicHoliday: z.boolean(),
  publicHolidayWorked: z.boolean(),
  hourValue: Money,
  unpaidBreaks: Breaks.nullable(),
  currency: ShiftCurrency.nullish(),
  /** Checked against its owner by ownEmployerId. */
  employerId: z.unknown().optional(),
  source: z.enum(["track", "fast"]).nullish(),
});
