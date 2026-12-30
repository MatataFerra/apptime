"use server";

import type { Production } from "@prisma/client";

import { ownEmployerId } from "@/services/Employer/owned";
import ShiftService from "@/services/Shift";
import { clashesWithSaved } from "@/services/Shift/clash";
import { ProductionShiftInput } from "@/services/Shift/input";
import { ProductionRecord } from "@/services/Shift/server";
import UserService from "@/services/User";

import type { ProductionInputsParsed } from "@/types/forms";

export default async function onCreateProductionShift(input: ProductionInputsParsed) {
  const currentUser = await UserService.getSessionOwner();

  if (!currentUser) {
    return null;
  }

  // Without the container the shift would be saved with no owner.
  const shiftId = currentUser.shifts?.id;
  if (!shiftId) return null;

  const parsed = ProductionShiftInput.safeParse(input);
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
    itemValue: data.itemValue,
    itemQuantity: data.itemQuantity,
    isPublicHoliday: data.isPublicHoliday,
    publicHolidayWorked: data.publicHolidayWorked,
    currency: data.currency ?? null,
    employerId: employerId ?? null,
    amount: 0,
    isClosed: true,
    notes: "",
    shiftId,
  })
    .closeShift()
    .checkPublicHoliday()
    .differenceInMinsBetweenStartAndEnd()
    .build<Production>();

  try {
    const productionService = new ProductionRecord(shift);

    await productionService.addContributions(data.contributions, currentUser.id);
    await productionService.addtaxes(data.taxes, currentUser.id);

    const response = await productionService.create();

    return {
      response: typeof response !== "string",
      createShift: response,
    };
  } catch (error) {
    // eslint-disable-next-line no-console -- server log for failed saves
    console.error("[production-job]", error);
    return null;
  }
}
