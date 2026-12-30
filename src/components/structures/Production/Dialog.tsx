"use client";

import { type PropsWithChildren, useEffect } from "react";

import { isPast } from "date-fns";
import { useTranslations } from "next-intl";

import { withContributions } from "@/services/Contribution/math";
import Pay from "@/services/Pay";
import ShiftService from "@/services/Shift";

import ShiftReviewDialog from "@/components/structures/share/ShiftReviewDialog";
import useJobRows from "@/components/structures/share/useJobRows";

import useMoney from "@/hooks/useMoney";
import useShortDateTime from "@/hooks/useShortDateTime";
import useUser from "@/hooks/useUser";

import { useProductionForm } from "@/store/useProductionForm";
import { useProductionTaxesOrContributionsStore } from "@/store/useTaxOrContributionStore";

function DialogProduction({ children }: PropsWithChildren) {
  const format$ = useMoney();
  const humanize = useShortDateTime();
  const t = useTranslations("shift");
  const holidayRate = useUser().data?.config?.holidayRate;
  const { values, dialog, setDialogState, formError } = useProductionForm((state) => state);
  const currency = values.currency;
  // In the shift's own currency.
  function money(value: number) {
    return format$(value, { currency });
  }
  const {
    taxesModule: { salaryElement: taxes },
    contributionsModule: { salaryElement: contributions },
  } = useProductionTaxesOrContributionsStore((state) => state);

  useEffect(() => {
    if (formError) return setDialogState(false);
  }, [formError, setDialogState, dialog]);

  const base = new ShiftService({
    itemValue: Number(values.itemValue ?? 0),
    itemQuantity: Number(values.itemQuantity),
    isPublicHoliday: !!values.isPublicHoliday,
    publicHolidayWorked: !!values.publicHolidayWorked,
    // Saved with the multiplier from Settings.
    holidayRate: holidayRate ?? null,
  })
    .checkPublicHoliday()
    .calculateEarnings();
  // Holiday pay and the like go on top of the pieces.
  const gross = withContributions(base, contributions);
  const afterTaxes = Pay.afterTax(gross, taxes);
  const earnings = {
    gross: isNaN(gross) ? 0 : gross,
    afterTaxes: isNaN(afterTaxes) ? 0 : afterTaxes,
  };

  const jobRows = useJobRows(values.name, values.employerId);
  const tags = [
    values.isPublicHoliday ? t("tags.public_holiday") : null,
    values.isPublicHoliday && values.publicHolidayWorked ? t("tags.worked_holiday") : null,
  ].filter(Boolean) as string[];

  return (
    <ShiftReviewDialog
      open={dialog}
      onOpenChange={setDialogState}
      formId="production-job"
      theme="production"
      currency={currency}
      ended={!!values.finishDate && isPast(new Date(values.finishDate))}
      gross={earnings.gross}
      afterTaxes={earnings.afterTaxes}
      taxes={taxes}
      tags={tags}
      rows={[
        ...jobRows,
        { label: t("fields.start"), value: humanize(values.startDate) },
        { label: t("fields.finish"), value: humanize(values.finishDate) },
        {
          label: t("fields.pieces"),
          value: `${values.itemQuantity ?? 0} × ${money(Number(values.itemValue ?? 0))}`,
        },
      ]}
    >
      {children}
    </ShiftReviewDialog>
  );
}

export default DialogProduction;
