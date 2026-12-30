"use server";

import type { Hourly } from "@prisma/client";
import isEmpty from "lodash/isEmpty";
import { z } from "zod";

import { ownEmployerId } from "@/services/Employer/owned";
import ShiftService from "@/services/Shift";
import { SalaryItemsInput, ShiftCurrency } from "@/services/Shift/input";
import { HourlyRecord } from "@/services/Shift/server";
import UserService from "@/services/User";

import type { TrackInputs } from "@/types/forms";

import { roundShiftTimes } from "@/utils/helpers/roundShift";

import type { ContributionElement, TaxElement } from "@/store/useTaxOrContributionStore";
import prisma from "#/prisma/client";

type UpdateTrackData = Partial<TrackInputs> & {
  taxes: TaxElement[];
  contributions: ContributionElement[];
};

/*
 * What closing a tracked shift can change. The rest of the row (its id,
 * container, holiday rate, source…) is the server's: unknown keys are dropped.
 */
const TrackClose = z.object({
  name: z.string().max(120).nullish(),
  startDate: z.string().min(1).max(100),
  endDate: z.string().max(100).nullish(),
  notes: z.string().max(2000).nullish(),
  // No ceiling: it's what the running shift already has, and it must be closable.
  hourValue: z.number().min(0),
  unpaidBreaks: z.number().min(0).nullish(),
  isPublicHoliday: z.boolean().optional(),
  publicHolidayWorked: z.boolean().optional(),
  currency: ShiftCurrency.nullish(),
  taxes: SalaryItemsInput,
  contributions: SalaryItemsInput,
});

export default async function onUpdateTrackJob(data: UpdateTrackData, shiftId: number | undefined) {
  const currentUser = await UserService.getSessionOwner();

  if (!currentUser) {
    return null;
  }

  const ownShiftId = currentUser.shifts?.id;
  if (!ownShiftId || !shiftId || isEmpty(data)) return null;

  const fields = TrackClose.safeParse(data);
  if (!fields.success) return null;
  const { taxes, contributions, ...shiftFields } = fields.data;

  // Only the user's own shift can be closed; someone else's id is "not found".
  const owned = await prisma.hourly
    .findFirst({ where: { id: shiftId, shift: { userId: currentUser.id } }, select: { id: true } })
    .catch(() => null);
  if (!owned) return null;

  // Sent back with the shift: still has to be one of the user's employers.
  const employerId = await ownEmployerId(currentUser.id, data.employerId);
  if (employerId === false) return null;

  // Settings → round tracked shifts to 5 or 15 minutes (0: exact).
  const config = await prisma.config
    .findUnique({ where: { userId: currentUser.id }, select: { roundMinutes: true } })
    .catch(() => null);
  const rounded =
    config?.roundMinutes && fields.data.startDate
      ? roundShiftTimes(
          new Date(fields.data.startDate),
          fields.data.endDate ? new Date(fields.data.endDate) : new Date(),
          config.roundMinutes
        )
      : null;

  // Which row it is and whose container it's in come from the server, not the client.
  const prepareShift = {
    ...shiftFields,
    ...(rounded && {
      startDate: rounded.start.toString(),
      endDate: rounded.end.toString(),
    }),
    ...(employerId !== undefined && { employerId }),
    id: owned.id,
    shiftId: ownShiftId,
    isClosed: true,
  };
  const shift = new ShiftService(prepareShift)
    .closeShift()
    .differenceInMinsBetweenStartAndEnd()
    .checkPublicHoliday()
    .build<Hourly>();

  try {
    const hourlyService = new HourlyRecord(shift);

    await hourlyService.addContributions(contributions, currentUser.id);
    await hourlyService.addtaxes(taxes, currentUser.id);

    const response = await hourlyService.update(owned.id);

    return {
      response: typeof response !== "string",
      createShift: response,
    };
  } catch (error) {
    // eslint-disable-next-line no-console -- server log for failed saves
    console.error("[update-track]", error);
    return null;
  }
}
