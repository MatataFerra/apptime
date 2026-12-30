"use server";

import type { Hourly } from "@prisma/client";

import { ownEmployerId } from "@/services/Employer/owned";
import ShiftService from "@/services/Shift";
import { TrackShiftInput } from "@/services/Shift/input";
import { ShiftRecord } from "@/services/Shift/server";
import UserService from "@/services/User";

export default async function onCreateTrackJob(data: Omit<Hourly, "id">) {
  const currentUser = await UserService.getSessionOwner();

  if (!currentUser) {
    return null;
  }

  // The shift goes into the signed-in user's container, whatever the client sent.
  const ownShiftId = currentUser.shifts?.id;
  if (!ownShiftId) return null;

  const parsedBody = TrackShiftInput.safeParse(data);

  if (!parsedBody.success) return null;

  const employerId = await ownEmployerId(currentUser.id, parsedBody.data.employerId ?? null);
  if (employerId === false) return null;

  const shiftTransform = new ShiftService({
    ...parsedBody.data,
    employerId: employerId ?? null,
    shiftId: ownShiftId,
  })
    .checkPublicHoliday()
    .build<Hourly>();

  try {
    const shift = await new ShiftRecord(shiftTransform).create<Hourly>();

    return {
      response: true,
      shift,
    };
  } catch (error) {
    return null;
  }
}
