import { useState } from "react";

import type { Hourly } from "@prisma/client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import ShiftService from "@/services/Shift";
import Toast from "@/services/Toast";

import { invalidateShiftQueries } from "@/utils/helpers/invalidateShiftQueries";
import useTrack from "@/hooks/useTrack";

import onDeleteShiftsBatch from "@/server-actions/delete-shifts-batch";
import onUpdateTrackJob from "@/server-actions/update-track";
import { useNotes } from "@/store/useNotesStore";
import { useShiftData } from "@/store/useShiftData";
import { useTrackTaxesOrContributionsStore } from "@/store/useTaxOrContributionStore";

/**
 * Closes the running tracked shift: the Finish button in Track and the
 * live-shift card on Home both use it, so they save exactly the same thing
 * (name, taxes added during the shift, end time set on the server).
 * `end` is for a shift that finished before the button was tapped.
 * `discard` is for one started by mistake: nothing is saved.
 */
function useFinishShift() {
  const queryClient = useQueryClient();
  const t = useTranslations("track.finish");
  const ts = useTranslations("shift");
  const { removelocalNote } = useNotes();
  const editedName = useShiftData((state) => state.data.name);
  const {
    taxesModule: { salaryElement: taxes },
    contributionsModule: { salaryElement: contributions },
  } = useTrackTaxesOrContributionsStore();
  const {
    user,
    updateShiftsInfo,
    updateShiftStatus,
    updateShiftUnclosed,
    updateShift,
    deleteShift,
    setIsClosing,
  } = useTrack();
  const [finishing, setFinishing] = useState(false);

  async function finish(shift: Partial<Hourly> | null | undefined, end?: Date) {
    if (!shift?.id || finishing) return false;

    setFinishing(true);
    setIsClosing(true);
    Toast({ message: t("closing"), type: "loading", description: t("saving") });

    const prepared = {
      ...shift,
      name: editedName || shift.name || null,
      shiftId: shift.shiftId ?? user?.shifts?.id ?? null,
    };
    const closed = new ShiftService({
      ...prepared,
      ...(end && { endDate: end.toString() }),
      isClosed: true,
    })
      .closeShift()
      .differenceInMinsBetweenStartAndEnd()
      .checkPublicHoliday()
      .build<Hourly>();

    // Optimistic: the Track monitor flips to "off the clock" right away.
    updateShift({ ...closed });
    updateShiftStatus(false);

    const response = await onUpdateTrackJob({ ...closed, taxes, contributions }, shift.id).catch(
      () => null
    );

    updateShiftsInfo();
    updateShiftUnclosed();
    invalidateShiftQueries(queryClient);
    setFinishing(false);

    if (response) {
      setIsClosing(false);
      removelocalNote();
      Toast({
        message: ts("saved"),
        type: "success",
        description: t("saved_description"),
      });
      return true;
    }

    updateShift({ ...prepared, endDate: prepared.endDate ?? null });
    updateShiftStatus(true);
    setIsClosing(false);
    Toast({
      message: t("failed"),
      type: "error",
      description: ts("try_again"),
    });
    return false;
  }

  async function discard(shift: Partial<Hourly> | null | undefined) {
    if (!shift?.id || finishing) return false;

    setFinishing(true);
    setIsClosing(true);
    const ids = { hourly: [shift.id], production: [] };
    const response = await onDeleteShiftsBatch({ ids }).catch(() => null);

    if (response) {
      deleteShift(shift.id);
      updateShiftStatus(false);
      removelocalNote();
    }
    invalidateShiftQueries(queryClient);
    setFinishing(false);
    setIsClosing(false);
    Toast(
      response
        ? { message: t("discarded"), type: "success" }
        : { message: t("discard_failed"), type: "error", description: ts("try_again") }
    );
    return !!response;
  }

  return { finish, discard, finishing };
}

export default useFinishShift;
