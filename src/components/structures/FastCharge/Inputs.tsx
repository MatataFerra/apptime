"use client";

import { type ChangeEvent, useEffect, useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";

import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useTranslations } from "next-intl";

import Toast from "@/services/Toast";

import type { HourlyType, SavedEmployer } from "@/types";
import type { SuccessApiResponse } from "@/types/api_response";
import type { FastChargeInputs } from "@/types/forms";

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
import { lastShiftDay } from "@/utils/helpers/lastShiftDay";
import useDefaultEmployer from "@/hooks/useDefaultEmployer";
import useFormatAndAddTime from "@/hooks/useFormatAndAddTime";
import useGetUniqueSalaryItems from "@/hooks/useGetUniqueSalaryItems";
import useHourlyShifts from "@/hooks/useHourlyShifts";
import { useCurrency } from "@/hooks/useMoney";
import useProductionShifts from "@/hooks/useProductionShifts";
import type { SalaryItems } from "@/hooks/useSalaryItems";
import useShiftNames from "@/hooks/useShiftNames";
import useUser from "@/hooks/useUser";
import useZodI18n from "@/hooks/useZodI18n";

import useRepeatPrefill from "./useRepeatPrefill";
import onCreateHourlyShift from "@/server-actions/hourly-job";
import { useFastChargeStore } from "@/store/useFastChargeStore";
import { useHourlyTaxesOrContributionsStore } from "@/store/useTaxOrContributionStore";

/** "2026-10-12" + "08:00" -> "2026-10-12T08:00" (empty until both are set). */
function joinDateTime(date?: string | null, time?: string | null) {
  return date && time ? `${date}T${time}` : "";
}

/** Something typed by hand; a prefilled rate alone isn't a draft. */
function hasDraft() {
  const { name, startDate, finishDate } = useFastChargeStore.getState().values;
  return !!(name || startDate || finishDate);
}

function InputsForm({ onStartOver }: { onStartOver: () => void }) {
  useZodI18n();
  /*
    Custom hook to get the values from the form
  */
  const {
    setValues: setStoreValue,
    reset: resetStoreValues,
    values: {
      startDate,
      finishDate,
      finishTime,
      startTime,
      currency: shiftCurrency,
      employerId: shiftEmployerId,
    },
    setDialogState,
  } = useFastChargeStore((state) => state);

  /*
    Custom hook to get the taxes from the store
  */
  const {
    taxesModule: { clear: clearTaxes, salaryElement: taxes, setSalaryItems: setTaxes },
    contributionsModule: {
      clear: clearContributions,
      salaryElement: contributions,
      setSalaryItems: setContributions,
    },
  } = useHourlyTaxesOrContributionsStore((state) => state);

  /*
    Use data and methods from the useForm hook
  */
  const { reset, control, register, setValue, getValues, handleSubmit, clearErrors } =
    useFormContext<FastChargeInputs>();
  // useWatch, not watch(): the React Compiler would memoize watch() and freeze the value.
  const nameWatch = useWatch({ control, name: "name" });
  const hourValueWatch = useWatch({ control, name: "hour-value" });
  const isPublicHolidayWatch = useWatch({ control, name: "is-public-holiday" });
  const isPublicHolidayWorkedWatch = useWatch({ control, name: "is-public-holiday-worked" });
  // Same reason for the errors: formState from the context freezes, useFormState doesn't.
  const { errors } = useFormState({ control });

  const defaultCurrency = useCurrency();
  const t = useTranslations("shift");
  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();
  const { names } = useShiftNames({ hourly, production }, nameWatch);

  /*
    set when user is typing to show datalist
  */
  const setWriting = useDatalistStore((state) => state.setWriting);

  const { uniqueTaxes, uniqueContributions } = useGetUniqueSalaryItems({
    localTaxes: taxes,
    localContributions: contributions,
  });

  /*
    observe when the submit is done
  */
  const { setDone } = observer();

  /*
    Custom hook to format the date and time
  */

  const formatStart = useFormatAndAddTime({
    date: startDate ?? "",
    time: startTime ?? "",
  });

  const formatEnd = useFormatAndAddTime({
    date: finishDate ?? "",
    time: finishTime ?? "",
  });

  /** While saving, the new shift is already in the list: it would clash with itself. */
  const [saving, setSaving] = useState(false);
  const clash = useOverlap(formatStart, formatEnd);
  const overlap = saving ? null : clash;
  const finishError = errors["finish-date"]?.message ?? errors["finish-time"]?.message ?? overlap;

  // Before the prefills below: they only fill what the draft left empty.
  const draft = useDraft(
    () => taxes.length > 0 || contributions.length > 0 || hasDraft(),
    () => {
      const { values } = useFastChargeStore.getState();
      setValue("name", values.name ?? "");
      setValue("hour-value", values.hourValue ?? "");
      setValue("unpaid-breaks", values.unpaidBreaks ?? "");
      setValue("is-public-holiday", values.fastHoliday ?? false);
      setValue("is-public-holiday-worked", values.fastWorked ?? false);
      setValue("start-date", values.startDate ?? "");
      setValue("start-time", values.startTime ?? "");
      setValue("finish-date", values.finishDate ?? "");
      setValue("finish-time", values.finishTime ?? "");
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

  /** Picking an employer (by hand or the default from Settings) brings its rate and currency. */
  function pickEmployer(employer: SavedEmployer | null) {
    setStoreValue({ employerId: employer?.id ?? null });
    if (!employer) return;
    if (employer.defaultRate != null) {
      const rate = String(employer.defaultRate);
      setValue("hour-value", rate, { shouldDirty: true });
      setStoreValue({ hourValue: rate });
    }
    if (employer.defaultCurrency) setStoreValue({ currency: employer.defaultCurrency });
  }
  useDefaultEmployer(shiftEmployerId, (employer) => {
    if (!draft.restored) pickEmployer(employer);
  });

  // Prefill the rate and breaks saved in Settings, without overwriting what was typed.
  const savedRate = user?.config?.hourValue;
  const savedBreaks = user?.config?.unpaidBreaks;
  useEffect(() => {
    if (savedRate && !getValues("hour-value")) {
      setValue("hour-value", String(savedRate));
      setStoreValue({ hourValue: String(savedRate) });
    }
    if (savedBreaks && !getValues("unpaid-breaks")) {
      setValue("unpaid-breaks", String(savedBreaks));
      setStoreValue({ unpaidBreaks: String(savedBreaks) });
    }
  }, [savedRate, savedBreaks, getValues, setValue, setStoreValue]);

  /*
    Start and finish are datetime-local inputs (Safari doesn't report changes
    on type="time"). They still fill the four fields the schema, Submit and the
    review read: start/finish date and time.
  */
  function setDateTime(which: "start" | "finish", value: string) {
    const [date = "", time = ""] = value.split("T");
    const opts = { shouldValidate: true, shouldDirty: true };
    setValue(`${which}-date`, date, opts);
    setValue(`${which}-time`, time, opts);
    setStoreValue(
      which === "start"
        ? { startDate: date, startTime: time }
        : { finishDate: date, finishTime: time }
    );
  }

  // "Edit" on the home's repeat card: that shift, moved to today.
  useRepeatPrefill(hourly, (shift, start, end) => {
    // The shift asked for replaces the draft.
    draft.dismiss();
    const opts = { shouldValidate: true, shouldDirty: true };
    const hourValue = String(shift.hourValue);
    const breaks = String(shift.unpaidBreaks ?? 0);
    setValue("name", shift.name ?? "", opts);
    setValue("hour-value", hourValue, opts);
    setValue("unpaid-breaks", breaks, opts);
    setValue("is-public-holiday", false);
    setValue("is-public-holiday-worked", false);
    setDateTime("start", format(start, "yyyy-MM-dd'T'HH:mm"));
    setDateTime("finish", format(end, "yyyy-MM-dd'T'HH:mm"));
    setStoreValue({
      name: shift.name ?? "",
      hourValue,
      unpaidBreaks: breaks,
      fastHoliday: false,
      fastWorked: false,
      currency: shift.currency ?? null,
      employerId: shift.employerId ?? null,
    });
    function item(i: { name: string; value: number; description?: string | null }) {
      return { name: i.name, value: i.value, description: i.description ?? null, fromDb: true };
    }
    setTaxes?.((shift.taxes ?? []).map(item));
    setContributions?.((shift.contributions ?? []).map(item));
  });

  function onSubmit(formData: FastChargeInputs) {
    const parseData = {
      startDate: formatStart,
      endDate: formatEnd,
      isPublicHoliday: formData["is-public-holiday"] ?? false,
      isWorked: formData["is-public-holiday-worked"] ?? false,
      hourValue: isNaN(Number(formData["hour-value"])) ? 0 : Number(formData["hour-value"]),
      name: formData["name"],
      unpaidBreaks: isNaN(Number(formData["unpaid-breaks"]))
        ? 0
        : Number(formData["unpaid-breaks"]),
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

    const previousUserData = queryClient.getQueryData<SuccessApiResponse<HourlyType[]>>([
      USE_QUERY_KEYS.HOURLY,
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
    queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.HOURLY] }).then(() => {
      const lastId = previousUserData?.hourly?.at(-1)?.id ?? Math.random();

      const newHourly = [
        ...(previousUserData?.hourly ?? []),
        {
          id: lastId + 1,
          startDate: parseData.startDate,
          currency: parseData.currency,
          employerId: parseData.employerId,
          endDate: parseData.endDate,
          name: parseData.name,
          hourValue: parseData.hourValue,
          isPublicHoliday: parseData.isPublicHoliday,
          publicHolidayWorked: parseData.isWorked,
          unpaidBreaks: parseData.unpaidBreaks,
          amount: 0,
          isClosed: true,
          notes: "",
          shiftId: user?.shifts?.id,
          taxes: parseData.taxes,
          contributions: parseData.contributions,
        },
      ];

      queryClient.setQueryData([USE_QUERY_KEYS.HOURLY], {
        ...previousUserData,
        hourly: [...newHourly],
      });

      return { previousUserData };
    });

    setDialogState(false);

    // A dropped connection rejects: same as a refusal, never silence.
    const request = onCreateHourlyShift(parseData).catch(() => null);

    request.then((response) => {
      setDone(true);
      if (response?.response) {
        Toast({
          type: "success",
          duration: 1500,
          message: t("created"),
        });

        // Fresh fields: after reset() alone, typing the same number again isn't noticed.
        return startOver();
      }

      // Undo the optimistic rows, then ask the server what's really there.
      Promise.all([
        queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.HOURLY] }),
        queryClient.cancelQueries({ queryKey: [USE_QUERY_KEYS.SALARY] }),
      ]).then(() => {
        queryClient.setQueryData([USE_QUERY_KEYS.HOURLY], {
          ...previousUserData,
          hourly: previousUserData?.hourly,
        });
        queryClient.setQueryData([USE_QUERY_KEYS.SALARY], {
          ...previousSalaryItemsData,
          salaryItems: {
            ...previousSalaryItemsData?.salaryItems,
          },
        });

        setSaving(false);
        queryClient.invalidateQueries({ queryKey: [USE_QUERY_KEYS.USER, user?.email] });
        queryClient.invalidateQueries({ queryKey: [USE_QUERY_KEYS.HOURLY] });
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

  const [lastDay] = useState(() => lastShiftDay());

  return (
    <>
      <Stack
        as="form"
        classes="w-full"
        orientation="horizontal"
        id="fast-charge"
        wrap
        onSubmit={handleSubmit(onSubmit)}
      >
        {draft.restored ? <DraftNotice onStartOver={startOver} /> : null}
        <Stack as="fieldset" orientation="vertical" classes="relative w-full">
          <Input
            label={t("fields.job_name")}
            variant="outlined"
            type="name"
            isError={!!errors["name"]}
            description={errors["name"]?.message}
            onKeyDown={() => setWriting("fast-name")}
            maxLength={MAX_SHIFT_NAME}
            {...register("name", {
              onChange: (e: ChangeEvent<HTMLInputElement>) => {
                setStoreValue({ name: e.target.value });
              },
            })}
          />
          <DatalistShiftNames
            field="fast-name"
            data={names}
            value={nameWatch}
            onSelect={(name) => {
              setValue("name", name, { shouldValidate: true, shouldDirty: true });
              setStoreValue({ name });
            }}
          />
        </Stack>
        {/* Adding the first employer here keeps the form; a link to Employers would lose it. */}
        <EmployerSelect
          allowCreate
          value={shiftEmployerId}
          newDefaults={{
            rate: Number(hourValueWatch) || null,
            currency: shiftCurrency || defaultCurrency,
          }}
          onChange={pickEmployer}
        />
        <Input
          containerClasses="flex-1"
          classes="h-full"
          label={t("fields.start")}
          name="start-datetime"
          type="datetime-local"
          isError={!!(errors["start-date"] || errors["start-time"])}
          description={errors["start-date"]?.message ?? errors["start-time"]?.message}
          max={`${lastDay}T23:59`}
          value={joinDateTime(startDate, startTime)}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            const start = e.target.value;
            setDateTime("start", start);

            // A shift rarely spans days: suggest a finish 8h later, same day.
            const finish = joinDateTime(finishDate, finishTime);
            if (start && needsDefaultFinish(start, finish)) {
              setDateTime("finish", defaultFinish(start));
            }
          }}
        />
        <Input
          containerClasses="flex-1"
          classes="h-full"
          label={t("fields.finish")}
          name="finish-datetime"
          type="datetime-local"
          isError={!!finishError}
          description={finishError ?? undefined}
          max={`${lastDay}T23:59`}
          value={joinDateTime(finishDate, finishTime)}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setDateTime("finish", e.target.value)}
        />
        <Input
          label={t("fields.hourly_rate")}
          type="number"
          step="any"
          min={0}
          measure={currencySymbol(shiftCurrency || defaultCurrency)}
          measurePlace="left"
          isError={!!errors["hour-value"]}
          description={errors["hour-value"]?.message}
          {...register("hour-value", {
            onChange: (e: ChangeEvent<HTMLInputElement>) => {
              clearErrors("hour-value");
              setStoreValue({ hourValue: e.target.value });
            },
          })}
        />
        <CurrencySelect
          value={shiftCurrency}
          onChange={(currency) => setStoreValue({ currency })}
        />
        <Input
          label={t("fields.unpaid_breaks")}
          measure={t("minutes_unit")}
          type="number"
          {...register("unpaid-breaks", {
            onChange: (e: ChangeEvent<HTMLInputElement>) => {
              setStoreValue({ unpaidBreaks: e.target.value });
            },
          })}
        />
        <input type="checkbox" hidden {...register("is-public-holiday")} />
        <input type="checkbox" hidden {...register("is-public-holiday-worked")} />
        <div className="mt-2 w-full">
          <HolidayChoice
            value={toHolidayValue(isPublicHolidayWatch, isPublicHolidayWorkedWatch)}
            onChange={(next) => {
              const { isPublicHoliday, publicHolidayWorked } = fromHolidayValue(next);
              setValue("is-public-holiday", isPublicHoliday);
              setValue("is-public-holiday-worked", publicHolidayWorked);
              setStoreValue({ fastHoliday: isPublicHoliday, fastWorked: publicHolidayWorked });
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
