"use client";

import { useFormContext, useWatch } from "react-hook-form";

import { isBefore } from "date-fns";
import { useTranslations } from "next-intl";

import type { ProductionInputs } from "@/types/forms";

import Dialog from "@/components/structures/Production/Dialog";
import StickyAction from "@/components/structures/share/StickyAction";
import useOverlap from "@/components/structures/ShiftForms/useOverlap";
import Box from "@/components/ui/Box";
import Button from "@/components/ui/Button";

import { showField } from "@/utils/helpers/showField";

import { useProductionForm } from "@/store/useProductionForm";

/** In the order they're on screen. */
const REQUIRED = ["start-date", "finish-date", "item-value", "item-quantity"] as const;

function Submit() {
  const {
    setDialogState,
    setFormError,
    values: { name },
  } = useProductionForm((state) => state);
  const { setError, control, clearErrors } = useFormContext<ProductionInputs>();
  const t = useTranslations("shift");
  const tv = useTranslations("validation");
  // useWatch, not watch(): the React Compiler would memoize watch() and freeze the value.
  const required = useWatch({ control, name: REQUIRED });
  const [startDate, finishDate] = required;

  const clash = useOverlap(startDate, finishDate);

  /** Says what's wrong next to the field, and takes the user there. */
  function reject(field: keyof ProductionInputs, message: string) {
    setError(field, { message });
    setFormError(true);
    showField(field);
  }

  function onOpenDialogAndCheckInputs() {
    clearErrors();

    // Last to first, so the first one missing ends up focused.
    const missing = REQUIRED.filter((_, i) => !required[i]);
    missing.toReversed().forEach((field) => reject(field, tv("required")));
    if (missing.length > 0) return;

    if (isBefore(new Date(finishDate), new Date(startDate))) {
      return reject("finish-date", t("errors.finish_before_start"));
    }

    // check if name field has white spaces at the beginning
    if (name && /^\s+/.test(name)) return reject("name", t("errors.name_invalid"));

    // The form already says which shift is in the way.
    if (clash) {
      setFormError(true);
      return showField("finish-date");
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
            onClick={() => onOpenDialogAndCheckInputs()}
          >
            {t("review_button")}
          </Button>
        </Box>
      </Dialog>
    </StickyAction>
  );
}

export default Submit;
