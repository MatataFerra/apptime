"use server";

import type { Hourly } from "@prisma/client";

import { ownEmployerId } from "@/services/Employer/owned";
import ShiftService from "@/services/Shift";
import { clashesWithSaved } from "@/services/Shift/clash";
import { HourlyShiftInput } from "@/services/Shift/input";
import { HourlyRecord } from "@/services/Shift/server";
import UserService from "@/services/User";

import type { FastChargeInputsParsed } from "@/types/forms";

export default async function onCreateHourlyShift(input: FastChargeInputsParsed) {
  const currentUser = await UserService.getSessionOwner();

  if (!currentUser) {
    return null;
  }

  // Without the container the shift would be saved with no owner.
  const shiftId = currentUser.shifts?.id;
  if (!shiftId) return null;

  const parsed = HourlyShiftInput.safeParse(input);
  if (!parsed.success) return null;
  const { data } = parsed;

  // Another job the same day is fine; the same hours twice are not.
  if (
    await clashesWithSaved(shiftId, {
      startDate: data.startDate,
      endDate: data.endDate,
    })
  ) {
    return { response: false, overlap: true } as const;
  }

  // Someone else's employer is refused, not silently dropped.
  const employerId = await ownEmployerId(currentUser.id, data.employerId ?? null);
  if (employerId === false) return null;

  const shift = new ShiftService({
    startDate: data.startDate,
    endDate: data.endDate,
    name: data.name?.trim(),
    isPublicHoliday: data.isPublicHoliday,
    publicHolidayWorked: data.isWorked,
    hourValue: data.hourValue,
    amount: 0,
    isClosed: true,
    notes: "",
    unpaidBreaks: data.unpaidBreaks,
    shiftId,
    currency: data.currency ?? null,
    employerId: employerId ?? null,
    source: "fast",
  })
    .closeShift()
    .checkPublicHoliday()
    .differenceInMinsBetweenStartAndEnd()
    .build<Hourly>();

  try {
    const hourlyService = new HourlyRecord(shift);

    await hourlyService.addContributions(data.contributions, currentUser.id);
    await hourlyService.addtaxes(data.taxes, currentUser.id);

    const response = await hourlyService.create();

    return {
      response: typeof response !== "string",
      createShift: response,
    };
  } catch (error) {
    // eslint-disable-next-line no-console -- server log for failed saves
    console.error("[hourly-job]", error);
    return null;
  }
}
