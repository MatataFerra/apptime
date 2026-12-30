"use server";

import { z } from "zod";

import { ownEmployerId } from "@/services/Employer/owned";
import SalaryItems, { type SalaryItemKind } from "@/services/SalaryItems";
import ShiftService from "@/services/Shift";
import { HourlyRecord, ProductionRecord } from "@/services/Shift/server";
import UserService from "@/services/User";

import type { HourlyType, ProductionType, SalaryItemInput } from "@/types";

import { isProductionShift } from "@/utils/helpers/isProductionShift";

import prisma from "#/prisma/client";

/** What an edit does to a shift's taxes, or to its contributions. */
export type SalaryItemEdits = {
  /** Ids to take off the shift. */
  remove: number[];
  /** New rates by id, for this shift only. */
  rateChanges: { id: number; value: number }[];
  /** Items to put on the shift; ones the user already saved are reused. */
  add?: SalaryItemInput[];
};

/*
 * What an edit can change. Everything else on the shift (its id, container,
 * holiday rate, source, taxes…) is the server's: unknown keys are dropped.
 */
const EditableShift = {
  id: z.number().int().positive(),
  name: z.string().max(120).nullish(),
  startDate: z.string().min(1).max(100),
  endDate: z.string().max(100).nullish(),
  notes: z.string().max(2000).nullish(),
  isPublicHoliday: z.boolean().optional(),
  publicHolidayWorked: z.boolean().optional(),
  currency: z.string().max(8).nullish(),
  employerId: z.number().int().positive().nullish(),
};
const HourlyEdit = z.object({
  ...EditableShift,
  hourValue: z.number().min(0),
  unpaidBreaks: z.number().min(0).nullish(),
});
const ProductionEdit = z.object({
  ...EditableShift,
  itemValue: z.number().min(0).nullish(),
  itemQuantity: z.number().min(0).nullish(),
});

const ItemId = z.number().int().positive();
const ItemEdits = z
  .object({
    remove: z.array(ItemId).max(50),
    rateChanges: z
      .array(z.object({ id: ItemId, value: z.number().min(0).max(100) }).strict())
      .max(20),
    add: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(60),
          value: z.number().min(0).max(100),
          description: z.string().trim().max(200).nullish(),
        })
      )
      .max(20)
      .default([]),
  })
  .default({ remove: [], rateChanges: [], add: [] });
const Edits = z.object({ taxes: ItemEdits, contributions: ItemEdits });

export default async function onEditShift(
  data: ProductionType | HourlyType,
  itemEdits: { taxes?: SalaryItemEdits; contributions?: SalaryItemEdits } = {}
) {
  const currentUser = await UserService.getSessionOwner();

  if (!currentUser?.shifts?.id) {
    return null;
  }

  const edits = Edits.safeParse(itemEdits);
  if (!edits.success) return null;

  // Decided once and used for both the ownership check and the write. (The
  // shift services each had their own test, so an itemValue of 0 or null
  // checked a production shift and then wrote the hourly row with that id.)
  const shiftKind = isProductionShift(data as never) ? "production" : "hourly";
  const parsed = (shiftKind === "production" ? ProductionEdit : HourlyEdit).safeParse(data);
  if (!parsed.success) return null;
  const { id, employerId: askedEmployer, ...fields } = parsed.data;
  const userId = currentUser.id;

  try {
    // Only the user's own shift can be edited, and it stays theirs.
    const item = { select: { id: true, name: true, description: true } };
    const query = {
      where: { id, shift: { userId } },
      select: { id: true, taxes: item, contributions: item },
    };
    const owned =
      shiftKind === "production"
        ? await prisma.production.findFirst(query)
        : await prisma.hourly.findFirst(query);
    if (!owned) return null;

    const employerId = await ownEmployerId(userId, askedEmployer);
    if (employerId === false) return null;

    const buildShift = new ShiftService({
      ...fields,
      ...(employerId !== undefined && { employerId }),
      shiftId: currentUser.shifts.id,
    } as never)
      .checkPublicHoliday()
      .differenceInMinsBetweenStartAndEnd()
      .closeShift()
      .build();

    const updateShift =
      shiftKind === "production"
        ? await new ProductionRecord(buildShift as ProductionType).update(owned.id)
        : await new HourlyRecord(buildShift as HourlyType).update(owned.id);

    // Only what this shift has can be taken off or changed.
    const links = [];
    const kinds: [SalaryItemKind, typeof owned.taxes, z.output<typeof ItemEdits>][] = [
      ["tax", owned.taxes, edits.data.taxes],
      ["contribution", owned.contributions, edits.data.contributions],
    ];
    for (const [kind, current, { remove, rateChanges, add }] of kinds) {
      const removed = current.filter((item) => remove.includes(item.id)).map((item) => item.id);
      if (removed.length > 0) links.push(SalaryItems.unlink(kind, shiftKind, owned.id, removed));

      // A rate changed here only applies to this shift: it moves to an item
      // with the new rate and the original stays as it is for the others.
      for (const change of rateChanges) {
        const item = current.find((i) => i.id === change.id);
        if (!item || removed.includes(item.id)) continue;
        const target = await SalaryItems.findOrCreate(kind, userId, {
          name: item.name,
          value: change.value,
          description: item.description,
        });
        if (target !== item.id) {
          links.push(SalaryItems.relink(kind, shiftKind, owned.id, item.id, target));
        }
      }

      const added = [];
      for (const { name, value, description } of add) {
        added.push(
          await SalaryItems.findOrCreate(kind, userId, {
            name,
            value,
            description: description || null,
          })
        );
      }
      if (added.length > 0) links.push(SalaryItems.link(kind, shiftKind, owned.id, added));
    }
    if (links.length > 0) await prisma.$transaction(links);

    return updateShift;
  } catch (error) {
    // eslint-disable-next-line no-console -- server log for failed saves
    console.error("[edit-shift]", error);
    return null;
  }
}
