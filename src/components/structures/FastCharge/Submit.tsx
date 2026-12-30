"use client";

import { useFormContext } from "react-hook-form";

import { isBefore, isEqual, isValid } from "date-fns";
import { useTranslations } from "next-intl";

import type { FastChargeInputs } from "@/types/forms";

import Dialog from "@/components/structures/FastCharge/Dialog";
import StickyAction from "@/components/structures/share/StickyAction";
import useOverlap from "@/components/structures/ShiftForms/useOverlap";
import Box from "@/components/ui/Box";
import Button from "@/components/ui/Button";

import { showField } from "@/utils/helpers/showField";
import useFormatAndAddTime from "@/hooks/useFormatAndAddTime";

import { useFastChargeStore } from "@/store/useFastChargeStore";

function Submit() {
  const {
    setDialogState,
    setFormError,
    values: { startDate, startTime, finishDate, finishTime, hourValue, name },
  } = useFastChargeStore((state) => state);

  const { setError, clearErrors } = useFormContext<FastChargeInputs>();
  const t = useTranslations("shift");
  const tv = useTranslations("validation");

  const formatStart = useFormatAndAddTime({
    date: startDate ?? "",
    time: startTime ?? "",
  });

  const formatEnd = useFormatAndAddTime({
    date: finishDate ?? "",
    time: finishTime ?? "",
  });

  const clash = useOverlap(formatStart, formatEnd);

  /** Says what's wrong next to the field, and takes the user there. */
  function reject(field: keyof FastChargeInputs, message: string, inputId: string = field) {
    setError(field, { message });
    setFormError(true);
    showField(inputId);
  }

  function onSubmitAndCheckInputs() {
    clearErrors();

    // Last to first, so the first one missing ends up focused. Date and time share an input.
    const missing = !startDate || !finishDate || !hourValue;
    if (!hourValue) reject("hour-value", tv("required"));
    if (!finishDate) reject("finish-date", tv("required"), "finish-datetime");
    if (!startDate) reject("start-date", tv("required"), "start-datetime");
    if (missing) return;

    const start = new Date(formatStart);
    const end = new Date(formatEnd);

    if (!isValid(end)) {
      return reject("finish-date", t("errors.finish_invalid"), "finish-datetime");
    }
    if (isEqual(end, start)) {
      return reject("finish-time", t("errors.finish_time_before_start"), "finish-datetime");
    }
    if (isBefore(end, start)) {
      return reject("finish-date", t("errors.finish_before_start"), "finish-datetime");
    }

    // check if name field has white spaces at the beginning
    if (name && /^\s+/.test(name)) return reject("name", t("errors.name_invalid"));

    // The form already says which shift is in the way.
    if (clash) {
      setFormError(true);
      return showField("finish-datetime");
    }

    setDialogState(true);
    setFormError(false);
  }

  return (
    <StickyAction>
      <Dialog>
        <Box classes="w-full">
          <Button
            type="button"
            variant="primary"
            classes="h-14 w-full rounded-2xl text-base font-semibold"
            onClick={() => onSubmitAndCheckInputs()}
          >
            {t("review_button")}
          </Button>
        </Box>
      </Dialog>
    </StickyAction>
  );
}

export default Submit;
