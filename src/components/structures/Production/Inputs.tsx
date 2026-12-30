"use client";

import { useEffect, useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import Toast from "@/services/Toast";

import type { ProductionType, SavedEmployer } from "@/types";
import type { SuccessApiResponse } from "@/types/api_response";
import type { ProductionInputs } from "@/types/forms";

import { observer } from "@/components/structures/SalaryItems/observer";
import CurrencySelect from "@/components/structures/ShiftForms/CurrencySelect";
import DatalistShiftNames from "@/components/structures/ShiftForms/Datalist";
import DraftNotice from "@/components/structures/ShiftForms/DraftNotice";
import EmployerSelect from "@/components/structures/ShiftForms/EmployerSelect";
import HolidayChoice, {
  fromHolidayValue,
  toHolidayValue,
} from "@/components/structures/ShiftForms/HolidayChoice";
import { useDatalistStore } from "@/components/structures/ShiftForms/store/useDatalistStore";
import useDraft from "@/components/structures/ShiftForms/useDraft";
import useOverlap from "@/components/structures/ShiftForms/useOverlap";
import Input from "@/components/ui/Input";
import Stack from "@/components/ui/Stack";
import Text from "@/components/ui/Text";

import { MAX_SHIFT_NAME } from "@/utils/constants";
import { currencySymbol } from "@/utils/constants/currencies";
import { USE_QUERY_KEYS } from "@/utils/constants/use-query";
import { defaultFinish, needsDefaultFinish } from "@/utils/helpers/defaultFinish";
import useDefaultEmployer from "@/hooks/useDefaultEmployer";
import useGetUniqueSalaryItems from "@/hooks/useGetUniqueSalaryItems";
import useHourlyShifts from "@/hooks/useHourlyShifts";
import { useCurrency } from "@/hooks/useMoney";
import useProductionShifts from "@/hooks/useProductionShifts";
import type { SalaryItems } from "@/hooks/useSalaryItems";
import useShiftNames from "@/hooks/useShiftNames";
import useUser from "@/hooks/useUser";
import useZodI18n from "@/hooks/useZodI18n";

import onCreateProductionShift from "@/server-actions/production-job";
import { useProductionForm } from "@/store/useProductionForm";
import { useProductionTaxesOrContributionsStore } from "@/store/useTaxOrContributionStore";

/** Something typed by hand; a prefilled rate alone isn't a draft. */
function hasDraft() {
  const { name, startDate, finishDate, itemQuantity } = useProductionForm.getState().values;
  return !!(name || startDate || finishDate || itemQuantity);
}

function InputsForm({ onStartOver }: { onStartOver: () => void }) {
  useZodI18n();
  /*
    Custom hook to get the values from the form
  */
  const {
    setValues: setStoreValues,
    reset: resetStoreValues,
    setDialogState,
  } = useProductionForm((state) => state);
  const shiftCurrency = useProductionForm((state) => state.values.currency);
  const shiftEmployerId = useProductionForm((state) => state.values.employerId);
  const defaultCurrency = useCurrency();

  /*
    Custom hook to get the taxes from the store
  */
  const {
    taxesModule: { clear: clearTaxes, salaryElement: taxes },
    contributionsModule: { clear: clearContributions, salaryElement: contributions },
  } = useProductionTaxesOrContributionsStore((state) => state);
  /*
    Use data and methods from the useForm hook
  */
  const { handleSubmit, register, control, reset, setValue, getValues, clearErrors } =
    useFormContext<ProductionInputs>();
  // useWatch, not watch(): the React Compiler would memoize watch() and freeze the value.
  const nameWatch = useWatch({ control, name: "name" });
  const isPublicHolidayWatch = useWatch({ control, name: "is-public-holiday" });
  const startWatch = useWatch({ control, name: "start-date" });
  const finishWatch = useWatch({ control, name: "finish-date" });
  const isWorkedWatch = useWatch({ control, name: "is-worked" });
  // Same reason for the errors: formState from the context freezes, useFormState doesn't.
  const { errors } = useFormState({ control });

  /*
    observe when the submit is done
  */
  const { setDone } = observer();

  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();
  const { names } = useShiftNames({ hourly, production }, nameWatch);

  /** While saving, the new shift is already in the list: it would clash with itself. */
  const [saving, setSaving] = useState(false);
  const clash = useOverlap(startWatch, finishWatch);
  const finishError = errors["finish-date"]?.message ?? (saving ? null : clash);

  // Before the prefills below: they only fill what the draft left empty.
  const draft = useDraft(
    () => taxes.length > 0 || contributions.length > 0 || hasDraft(),
    () => {
      const { values } = useProductionForm.getState();
      setValue("name", values.name ?? "");
      setValue("start-date", values.startDate ?? "");
      setValue("finish-date", values.finishDate ?? "");
      setValue("item-value", values.itemValue ?? "");
      setValue("item-quantity", values.itemQuantity ?? "");
      setValue("is-public-holiday", values.isPublicHoliday ?? false);
      setValue("is-worked", values.publicHolidayWorked ?? false);
    },
    resetStoreValues
  );

  function startOver() {
    resetStoreValues();
    clearTaxes();
    clearContributions();
    reset();
    onStartOver();
  }

  /** Picking an employer (by hand or the default from Settings) brings its currency;
   * its rate is per hour, not per item. */
  function pickEmployer(employer: SavedEmployer | null) {
    setStoreValues({ employerId: employer?.id ?? null });
    if (employer?.defaultCurrency) setStoreValues({ currency: employer.defaultCurrency });
  }
  useDefaultEmployer(shiftEmployerId, (employer) => {
    if (!draft.restored) pickEmployer(employer);
  });

  // Prefill the value per item saved in Settings, without overwriting what was typed.
  const savedItemValue = user?.config?.itemValue;
  useEffect(() => {
    if (savedItemValue && !getValues("item-value")) {
      setValue("item-value", String(savedItemValue));
      setStoreValues({ itemValue: String(savedItemValue) });
    }
  }, [savedItemValue, getValues, setValue, setStoreValues]);

  /*
    set when user is typing to show datalist
  */
  const setWriting = useDatalistStore((state) => state.setWriting);
  const t = useTranslations("shift");

  const { uniqueTaxes, uniqueContributions } = useGetUniqueSalaryItems({
    localTaxes: taxes,
    localContributions: contributions,
  });

  function onSubmit(formData: ProductionInputs) {
    const parseData = {
      startDate: new Date(formData["start-date"]).toString(),
      endDate: new Date(formData["finish-date"]).toString(),
      itemValue: parseFloat(formData["item-value"]),
      itemQuantity: parseFloat(formData["item-quantity"]),
      isPublicHoliday: formData["is-public-holiday"],
      publicHolidayWorked: formData["is-worked"],
      name: formData["name"],
      taxes,
      contributions,
      currency: shiftCurrency ?? null,
      employerId: shiftEmployerId ?? null,
    };

    // Submit doesn't open the review on a clash; this is for one that came up meanwhile.
    if (clash) return setDialogState(false);
    setSaving(true);

    Toast({
      type: "loading",
      message: t("processing"),
      description: t("please_wait"),
      duration: Infinity,
    });

    const previousUserData = queryClient.getQueryData<SuccessApiResponse<ProductionType[]>>([
      USE_QUERY_KEYS.PRODUCTION,
    ]);

    const previousSalaryItemsData = queryClient.getQueryData<SuccessApiResponse<SalaryItems>>([
      USE_QUERY_KEYS.SALARY,
    ]);

    //* Optimistic update
    queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.SALARY] }).then(() => {
      const prevTaxes = previousSalaryItemsData?.salaryItems?.taxes?.map((taxes) => {
        return {
          ...taxes,
        };
      });

      const prevContributions = previousSalaryItemsData?.salaryItems?.contributions?.map(
        (contributions) => {
          return {
            ...contributions,
          };
        }
      );

      const lastIdTax = prevTaxes?.at(-1)?.id ?? Math.random();
      const lastIdContribution = prevContributions?.at(-1)?.id ?? Math.random();

      // Placeholder rows until the refetch brings the saved ones.
      const uniqueTax = uniqueTaxes?.map((tax) => ({
        ...tax,
        id: lastIdTax + 1,
        archived: false,
        userId: null,
        // Saved with this shift, so one shift uses it.
        uses: 1,
      }));

      const uniqueContribution = uniqueContributions?.map((contribution) => ({
        ...contribution,
        id: lastIdContribution + 1,
        archived: false,
        userId: null,
        // Saved with this shift, so one shift uses it.
        uses: 1,
      }));

      const all = prevTaxes?.concat(uniqueTax ?? []);
      const allContributions = prevContributions?.concat(uniqueContribution ?? []);

      queryClient.setQueryData(["salary"], {
        ...previousSalaryItemsData,
        salaryItems: {
          taxes: all,
          contributions: allContributions,
        },
      });

      return { previousSalaryItemsData };
    });

    //* Optimistic update
    queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.PRODUCTION] }).then(() => {
      const lastId = previousUserData?.production?.at(-1)?.id ?? Math.random();

      const newProduction = [
        ...(previousUserData?.production ?? []),
        {
          id: lastId + 1,
          startDate: parseData.startDate,
          currency: parseData.currency,
          employerId: parseData.employerId,
          endDate: parseData.endDate,
          name: parseData.name,
          amount: 0,
          isClosed: true,
          notes: "",
          itemValue: parseData.itemValue,
          itemQuantity: parseData.itemQuantity,
          shiftId: user?.shifts?.id,
          isPublicHoliday: parseData.isPublicHoliday,
          publicHolidayWorked: parseData.publicHolidayWorked,
          taxes: parseData.taxes,
          contributions: parseData.contributions,
        },
      ];

      queryClient.setQueryData([USE_QUERY_KEYS.PRODUCTION], {
        ...previousUserData,
        production: [...newProduction],
      });

      return { previousUserData };
    });

    setDialogState(false);

    // A dropped connection rejects: same as a refusal, never silence.
    const request = onCreateProductionShift(parseData).catch(() => null);

    request.then((response) => {
      setDone(true);
      if (response?.response) {
        Toast({
          type: "success",
          message: t("created"),
          duration: 3000,
        });

        // Fresh fields: after reset() alone, typing the same number again isn't noticed.
        return startOver();
      }

      // Undo the optimistic rows, then ask the server what's really there.
      Promise.all([
        queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.PRODUCTION] }),
        queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.SALARY] }),
      ]).then(() => {
        queryClient.setQueryData([USE_QUERY_KEYS.PRODUCTION], {
          ...previousUserData,
          production: previousUserData?.production,
        });
        queryClient.setQueryData([USE_QUERY_KEYS.SALARY], {
          ...previousSalaryItemsData,
          salaryItems: {
            ...previousSalaryItemsData?.salaryItems,
          },
        });

        setSaving(false);
        queryClient.invalidateQueries({ queryKey: [USE_QUERY_KEYS.USER, user?.email] });
        queryClient.invalidateQueries({ queryKey: [USE_QUERY_KEYS.PRODUCTION] });
        queryClient.invalidateQueries({ queryKey: [USE_QUERY_KEYS.SALARY] });
      });

      // The form keeps what was typed, so trying again is one tap.
      const overlap = !!response && "overlap" in response;
      Toast({
        type: "error",
        message: overlap ? t("overlap") : t("save_failed"),
        description: overlap ? t("form_kept") : t("form_kept_try_again"),
        duration: 6000,
      });
    });
  }

  return (
    <>
      <Stack
        as="form"
        orientation="horizontal"
        id="production-job"
        wrap
        onSubmit={handleSubmit(onSubmit)}
      >
        {draft.restored ? <DraftNotice onStartOver={startOver} /> : null}
        <Stack as="fieldset" orientation="vertical" classes="relative w-full">
          <Input
            containerClasses="grow"
            variant="outlined"
            label={t("fields.job_name")}
            type="name"
            isError={!!errors["name"]}
            description={errors["name"]?.message}
            onKeyDown={() => setWriting("production-name")}
            maxLength={MAX_SHIFT_NAME}
            {...register("name", {
              onChange: (e) => {
                setStoreValues({ name: e.target.value });
              },
            })}
          />
          <DatalistShiftNames
            field="production-name"
            data={names}
            value={nameWatch}
            onSelect={(name) => {
              setValue("name", name, { shouldValidate: true, shouldDirty: true });
              setStoreValues({ name });
            }}
          />
        </Stack>
        {/* Adding the first employer here keeps the form; a link to Employers would lose it. */}
        <EmployerSelect
          allowCreate
          value={shiftEmployerId}
          newDefaults={{ currency: shiftCurrency || defaultCurrency }}
          onChange={pickEmployer}
        />
        {/* One per line: side by side they cut the time off. */}
        <Stack as="fieldset" orientation="vertical" classes="w-full">
          <Input
            classes="h-full"
            label={t("fields.start")}
            type="datetime-local"
            isError={!!errors["start-date"]}
            description={errors["start-date"]?.message}
            {...register("start-date", {
              onChange(e) {
                const start = e.target.value;
                clearErrors(["start-date", "finish-date"]);
                setStoreValues({ startDate: start });

                // A shift rarely spans days: suggest a finish on the same day.
                if (start && needsDefaultFinish(start, getValues("finish-date"))) {
                  const finish = defaultFinish(start);
                  setValue("finish-date", finish, { shouldValidate: true });
                  setStoreValues({ finishDate: finish });
                }
              },
            })}
          />
          <Input
            classes="h-full"
            label={t("fields.finish")}
            type="datetime-local"
            isError={!!finishError}
            description={finishError ?? undefined}
            {...register("finish-date", {
              onChange(e) {
                clearErrors("finish-date");
                setStoreValues({ finishDate: e.target.value });
              },
            })}
          />
        </Stack>
        {/* Value and quantity side by side. */}
        <Stack grid cols={2} as="fieldset" classes="w-full">
          <Input
            label={t("fields.item_value")}
            min={0}
            type="number"
            inputMode="decimal"
            step={"any"}
            measure={currencySymbol(shiftCurrency || defaultCurrency)}
            isError={!!errors["item-value"]}
            description={errors["item-value"]?.message ?? t("fields.item_value_hint")}
            measurePlace="left"
            {...register("item-value", {
              onChange(e) {
                clearErrors("item-value");
                setStoreValues({ itemValue: e.target.value });
              },
            })}
          />
          <Input
            label={t("fields.quantity")}
            min={0}
            type="number"
            inputMode="numeric"
            isError={!!errors["item-quantity"]}
            description={errors["item-quantity"]?.message}
            {...register("item-quantity", {
              onChange(e) {
                clearErrors("item-quantity");
                setStoreValues({ itemQuantity: e.target.value });
              },
            })}
          />
        </Stack>
        <div className="w-full">
          <CurrencySelect
            value={shiftCurrency}
            onChange={(currency) => setStoreValues({ currency })}
          />
        </div>
        <input type="checkbox" hidden {...register("is-public-holiday")} />
        <input type="checkbox" hidden {...register("is-worked")} />
        <div className="mt-2 w-full">
          <HolidayChoice
            value={toHolidayValue(isPublicHolidayWatch, isWorkedWatch)}
            onChange={(next) => {
              const { isPublicHoliday, publicHolidayWorked } = fromHolidayValue(next);
              setValue("is-public-holiday", isPublicHoliday);
              setValue("is-worked", publicHolidayWorked);
              setStoreValues({ isPublicHoliday, publicHolidayWorked });
            }}
          />
        </div>
      </Stack>
    </>
  );
}

/** "Start over" mounts the fields again, so the prefills from Settings run as on a first visit. */
function Inputs() {
  const [round, setRound] = useState(0);
  return <InputsForm key={round} onStartOver={() => setRound((n) => n + 1)} />;
}

export default Inputs;
