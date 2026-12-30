"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { useQueryClient } from "@tanstack/react-query";
import { format, isBefore } from "date-fns";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import Toast from "@/services/Toast";
import ut from "@/services/Utilities/client";

import type { ProductionType, UserType } from "@/types";

import Footer from "@/components/structures/Dashboard/Table/Dialog/Edit/Footer";
import SalaryItems from "@/components/structures/Dashboard/Table/Dialog/Edit/SalaryItems";
import useUnsaved from "@/components/structures/Dashboard/Table/Dialog/Edit/useUnsaved";
import { useSalaryItemEdits } from "@/components/structures/Dashboard/Table/Dialog/store/salaryItemEdits";
import EmployerSelect from "@/components/structures/ShiftForms/EmployerSelect";
import HolidayChoice, {
  fromHolidayValue,
  toHolidayValue,
} from "@/components/structures/ShiftForms/HolidayChoice";
import Input from "@/components/ui/Input";

import { MAX_SHIFT_NAME } from "@/utils/constants";

import onEditShift from "@/server-actions/edit-shift";
import { useTableStore } from "@/store/useTableStore";

type Props = {
  shift: ProductionType;
  user: UserType | null | undefined;
};

type EditProductionShiftForm = {
  startDate: string;
  endDate: string;
  name: string;
  itemValue: string;
  itemQuantity: string;
  isPublicHoliday: boolean;
  publicHolidayWorked: boolean;
};

function TableDialogEditProduction({ shift, user }: Props) {
  // What the form opens with: it counts as edited only if it differs from this.
  const saved: EditProductionShiftForm = {
    name: shift.name ?? "",
    startDate: format(shift.startDate, "yyyy-MM-dd'T'HH:mm"),
    endDate: format(shift.endDate!, "yyyy-MM-dd'T'HH:mm"),
    itemValue: String(shift.itemValue ?? 0),
    itemQuantity: String(shift.itemQuantity ?? 0),
    isPublicHoliday: shift.isPublicHoliday,
    publicHolidayWorked: shift.publicHolidayWorked,
  };
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<EditProductionShiftForm>({ defaultValues: saved });
  const isPublicHoliday = useWatch({
    control,
    name: "isPublicHoliday",
    defaultValue: shift.isPublicHoliday,
  });
  const publicHolidayWorked = useWatch({
    control,
    name: "publicHolidayWorked",
    defaultValue: shift.publicHolidayWorked,
  });
  const router = useRouter();
  const t = useTranslations("dashboard.edit");
  const ts = useTranslations("shift");
  const queryClient = useQueryClient();
  const { setStep } = useTableStore((state) => state);
  const [employerId, setEmployerId] = useState(shift.employerId ?? null);
  const { taxes, contributions, changed, reset } = useSalaryItemEdits();
  const unsaved = isDirty || changed || employerId !== (shift.employerId ?? null);
  useUnsaved(unsaved);

  function onHandleEdit(data: EditProductionShiftForm) {
    const {
      startDate,
      endDate,
      itemValue,
      isPublicHoliday,
      publicHolidayWorked,
      itemQuantity,
      name,
    } = data;

    const shiftUpdated = {
      ...shift,
      // Untouched, they keep the seconds the fields don't show.
      startDate: startDate === saved.startDate ? shift.startDate : new Date(startDate).toString(),
      endDate: endDate === saved.endDate ? shift.endDate : new Date(endDate).toString(),
      itemValue: Number(itemValue),
      itemQuantity: Number(itemQuantity),
      isPublicHoliday,
      publicHolidayWorked,
      name,
      employerId,
    };

    if (!unsaved) {
      Toast({
        type: "error",
        message: t("no_changes"),
        duration: 1000,
      });

      return;
    }

    if (isBefore(new Date(endDate), new Date(startDate))) {
      setError("endDate", {
        message: ts("errors.finish_before_start"),
      });

      Toast({
        type: "error",
        message: t("check_dates"),
        duration: 1000,
      });

      return;
    }

    const saving = onEditShift(shiftUpdated, { taxes, contributions }).catch(() => null);

    saving.then(async (res) => {
      Toast({
        type: "loading",
        message: t("updating"),
        duration: Infinity,
      });

      await ut.delay(1500);

      if (res) {
        Toast({
          type: "success",
          message: t("updated"),
          duration: 2000,
        });

        queryClient.refetchQueries({ queryKey: ["user", user?.email] });
        // A rate change can add a tax and changes the shift totals.
        queryClient.invalidateQueries({ queryKey: ["salary"] });
        queryClient.invalidateQueries({ queryKey: ["hourly"] });
        queryClient.invalidateQueries({ queryKey: ["production"] });
        setStep("info");

        reset();
        router.refresh();
      } else {
        Toast({
          type: "error",
          message: t("update_failed"),
          duration: 2000,
        });
      }
    });
  }

  return (
    <form className="flex w-full flex-col gap-4" onSubmit={handleSubmit(onHandleEdit)}>
      <Input
        type="text"
        label={ts("fields.job")}
        maxLength={MAX_SHIFT_NAME}
        {...register("name")}
      />
      <Input type="datetime-local" label={ts("fields.start")} {...register("startDate")} />
      <Input
        type="datetime-local"
        label={ts("fields.finish")}
        isError={!!errors["endDate"]}
        description={errors["endDate"]?.message}
        {...register("endDate")}
      />
      <Input
        type="number"
        label={ts("fields.item_value")}
        step={"any"}
        placeholder={shift?.itemValue?.toString()}
        {...register("itemValue")}
      />
      <Input
        type="number"
        label={ts("fields.pieces")}
        placeholder={shift?.itemQuantity?.toString()}
        {...register("itemQuantity")}
      />
      <input type="checkbox" hidden {...register("isPublicHoliday")} />
      <input type="checkbox" hidden {...register("publicHolidayWorked")} />
      {/* "New employer…" right here: a shift without one is one tap from having it. */}
      <EmployerSelect
        allowCreate
        createLink
        newDefaults={{ currency: shift.currency }}
        value={employerId}
        onChange={(employer) => setEmployerId(employer?.id ?? null)}
        classes="mt-0 mb-0"
      />
      <HolidayChoice
        value={toHolidayValue(isPublicHoliday, publicHolidayWorked)}
        onChange={(next) => {
          const { isPublicHoliday, publicHolidayWorked } = fromHolidayValue(next);
          setValue("isPublicHoliday", isPublicHoliday, { shouldDirty: true });
          setValue("publicHolidayWorked", publicHolidayWorked, { shouldDirty: true });
        }}
      />
      <SalaryItems shift={shift} kind="contribution" />
      <SalaryItems shift={shift} kind="tax" />
      <Footer />
    </form>
  );
}

export default TableDialogEditProduction;
