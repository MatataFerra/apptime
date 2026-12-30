"use server";

import { isBefore, isValid } from "date-fns";
import { z } from "zod";

import { clashesWithSaved } from "@/services/Shift/clash";
import UserService from "@/services/User";

import prisma from "#/prisma/client";

const Input = z
  .object({ id: z.number().int().positive(), startDate: z.string().min(1).max(100) })
  .strict();

/** A phone clock a little ahead of the server's isn't a shift in the future. */
const CLOCK_SLACK = 2 * 60_000;

/**
 * Moves the start of the user's running shift, for one they forgot to start
 * on time. Only the time it adds has to be free of other shifts.
 */
export default async function onUpdateTrackStart(input: z.input<typeof Input>) {
  const user = await UserService.getSessionOwner();
  const shiftId = user?.shifts?.id;
  if (!user || !shiftId) return null;

  const parsed = Input.safeParse(input);
  if (!parsed.success) return null;
  const { id, startDate } = parsed.data;

  const start = new Date(startDate);
  if (!isValid(start) || start.valueOf() > Date.now() + CLOCK_SLACK) return null;

  try {
    // Someone else's shift, or one already finished, is "not found".
    const running = await prisma.hourly.findFirst({
      where: { id, isClosed: false, shift: { userId: user.id } },
      select: { id: true, startDate: true },
    });
    if (!running) return null;

    if (
      isBefore(start, new Date(running.startDate)) &&
      (await clashesWithSaved(shiftId, { startDate, endDate: running.startDate }, id))
    ) {
      return { response: false, overlap: true } as const;
    }

    await prisma.hourly.update({ where: { id }, data: { startDate }, select: { id: true } });
    return { response: true } as const;
  } catch (error) {
    // eslint-disable-next-line no-console -- server log for failed saves
    console.error("[update-track-start]", error);
    return null;
  }
}
