"use client";

import { type FormEvent, useId, useMemo, useState } from "react";

import { format, isPast } from "date-fns";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { withContributions } from "@/services/Contribution/math";
import Pay from "@/services/Pay";
import ShiftService from "@/services/Shift";

import type { SavedEmployer } from "@/types";

import Drawer from "@/components/modules/Production/Drawer";
import {
  clearBatchDraft,
  readBatchDraft,
  useKeepBatchDraft,
} from "@/components/structures/share/batch/batchDraft";
import BatchPreview from "@/components/structures/share/batch/BatchPreview";
import BatchScheduleFields from "@/components/structures/share/batch/BatchScheduleFields";
import useBatchSave from "@/components/structures/share/batch/useBatchSave";
import {
  type ScheduleDraft,
  toNumber,
  toShiftDates,
  useBatchSchedule,
} from "@/components/structures/share/batch/useBatchSchedule";
import ShiftReviewDialog from "@/components/structures/share/ShiftReviewDialog";
import StickyAction from "@/components/structures/share/StickyAction";
import useJobRows from "@/components/structures/share/useJobRows";
import CurrencySelect from "@/components/structures/ShiftForms/CurrencySelect";
import DatalistShiftNames from "@/components/structures/ShiftForms/Datalist";
import DraftNotice from "@/components/structures/ShiftForms/DraftNotice";
import EmployerSelect from "@/components/structures/ShiftForms/EmployerSelect";
import { useDatalistStore } from "@/components/structures/ShiftForms/store/useDatalistStore";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Stack from "@/components/ui/Stack";

import { MAX_SHIFT_NAME } from "@/utils/constants";
import { currencySymbol } from "@/utils/constants/currencies";
import { datePattern } from "@/utils/helpers/dateFormats";
import { showField } from "@/utils/helpers/showField";
import { cn } from "@/utils/helpers/styleMerger";
import useDateLocale from "@/hooks/useDateLocale";
import useDefaultEmployer from "@/hooks/useDefaultEmployer";
import useHourlyShifts from "@/hooks/useHourlyShifts";
import useMoney, { useCurrency } from "@/hooks/useMoney";
import useProductionShifts from "@/hooks/useProductionShifts";
import useShiftNames from "@/hooks/useShiftNames";
import useUser from "@/hooks/useUser";

import onCreateProductionBatch from "@/server-actions/production-batch";
import { DRAFT_KEYS } from "@/store/draftStorage";
import { useProductionTaxesOrContributionsStore } from "@/store/useTaxOrContributionStore";

const FORM_ID = "production-batch";
const DRAFT_KEY = DRAFT_KEYS.PRODUCTION_BATCH;

type Draft = {
  name: string;
  employerId: number | null;
  currency: string | null;
  typedItemValue: string | null;
  defaultQuantity: string;
  quantities: Record<string, string>;
  schedule: ScheduleDraft;
};

function quantityId(key: string) {
  return `batch-quantity-${key}`;
}

/**
 * Production for a stretch of days: the first shift's hours repeated on the
 * chosen weekdays, one rate for all, and a quantity per day (bins change from
 * day to day). The quantity typed above fills every day until a day is edited.
 */
function BatchForm({ onStartOver }: { onStartOver: () => void }) {
  const t = useTranslations("shift");
  const tb = useTranslations("shift.batch");
  const tv = useTranslations("validation");
  const dateLocale = useDateLocale();
  const money = useMoney();
  const defaultCurrency = useCurrency();

  const { data: user } = useUser();
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();

  const [saved] = useState(() => readBatchDraft<Draft>(DRAFT_KEY));
  const [restored, setRestored] = useState(saved !== null);
  const [name, setName] = useState(saved?.name ?? "");
  const [employerId, setEmployerId] = useState<number | null>(saved?.employerId ?? null);
  const [currency, setCurrency] = useState<string | null>(saved?.currency ?? null);
  /** null until typed: the value per item saved in Settings shows instead. */
  const [typedItemValue, setItemValue] = useState<string | null>(saved?.typedItemValue ?? null);
  /** Tapped "Review" with the rate empty. */
  const [rateAsked, setRateAsked] = useState(false);
  const [defaultQuantity, setDefaultQuantity] = useState(saved?.defaultQuantity ?? "");
  /** Quantities edited day by day; the others use `defaultQuantity`. */
  const [quantities, setQuantities] = useState<Record<string, string>>(saved?.quantities ?? {});
  const [review, setReview] = useState(false);
  const batch = useBatchSave("production");
  const schedule = useBatchSchedule(saved?.schedule);
  const missingId = useId();
  const { chosen } = schedule;

  const jobRows = useJobRows(name, employerId);
  const { names } = useShiftNames({ hourly, production }, name);

  const savedItemValue = user?.config?.itemValue;
  const itemValue = typedItemValue ?? (savedItemValue ? String(savedItemValue) : "");

  /** Picking an employer (by hand or the default from Settings) brings its currency. */
  function pickEmployer(employer: SavedEmployer | null) {
    setEmployerId(employer?.id ?? null);
    if (employer?.defaultCurrency) setCurrency(employer.defaultCurrency);
  }
  useDefaultEmployer(employerId, (employer) => {
    if (!restored) pickEmployer(employer);
  });
  const setWriting = useDatalistStore((state) => state.setWriting);

  const {
    taxesModule: { clear: clearTaxes, salaryElement: taxes },
    contributionsModule: { clear: clearContributions, salaryElement: contributions },
  } = useProductionTaxesOrContributionsStore((state) => state);

  function quantityOf(key: string) {
    return quantities[key] ?? defaultQuantity;
  }

  const withoutQuantity = chosen.filter((day) => toNumber(quantityOf(day.key)) === 0);
  const missing = withoutQuantity.length;

  const totals = useMemo(() => {
    const value = toNumber(itemValue);
    let items = 0;
    let gross = 0;

    for (const day of chosen) {
      const quantity = toNumber(quantities[day.key] ?? defaultQuantity);
      items += quantity;
      gross += new ShiftService({ itemValue: value, itemQuantity: quantity }).calculateEarnings();
    }

    // Holiday pay and the like go on top.
    gross = withContributions(Math.round(gross * 100) / 100, contributions);
    return { items, gross, afterTaxes: Pay.afterTax(gross, taxes) };
  }, [chosen, itemValue, quantities, defaultQuantity, taxes, contributions]);

  function reset() {
    setName("");
    setEmployerId(null);
    setCurrency(null);
    setDefaultQuantity("");
    setQuantities({});
    schedule.reset();
    setRestored(false);
    setRateAsked(false);
    clearTaxes();
    clearContributions();
    // By hand too: leaving the page while it saves unmounts the form.
    clearBatchDraft(DRAFT_KEY);
  }

  function startOver() {
    clearTaxes();
    clearContributions();
    clearBatchDraft(DRAFT_KEY);
    onStartOver();
  }

  useKeepBatchDraft<Draft>(
    DRAFT_KEY,
    {
      name,
      employerId,
      currency,
      typedItemValue,
      defaultQuantity,
      quantities,
      schedule: schedule.draft,
    },
    !!(name || defaultQuantity || schedule.start || schedule.finish)
  );

  /** Opens the review, or marks what's missing and goes to the first one. */
  function onReview() {
    // Last to first, so the first one missing ends up focused.
    if (missing > 0) {
      showField(defaultQuantity ? quantityId(withoutQuantity[0].key) : "batch-quantity");
    }
    if (!itemValue) {
      setRateAsked(true);
      showField("batch-item-value");
    }
    if (schedule.check() && itemValue && missing === 0) setReview(true);
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    if (batch.saving || chosen.length === 0 || missing > 0) return;
    setReview(false);

    const dates = toShiftDates(chosen);
    await batch.run(
      chosen.length,
      () =>
        onCreateProductionBatch({
          name: name.trim() || null,
          itemValue: toNumber(itemValue),
          currency,
          employerId,
          taxes,
          contributions,
          shifts: chosen.map((day, i) => ({
            ...dates[i],
            itemQuantity: toNumber(quantityOf(day.key)),
          })),
        }),
      reset
    );
  }

  return (
    <Stack orientation="vertical" spacing={4} classes="w-full">
      <Stack
        as="form"
        id={FORM_ID}
        orientation="horizontal"
        wrap
        classes="w-full"
        onSubmit={onSave}
      >
        {restored ? <DraftNotice onStartOver={startOver} /> : null}
        <Stack as="fieldset" orientation="vertical" classes="relative w-full">
          <Input
            label={t("fields.job_name")}
            name="batch-name"
            maxLength={MAX_SHIFT_NAME}
            variant="outlined"
            value={name}
            onKeyDown={() => setWriting("production-batch-name")}
            onChange={(e) => setName(e.target.value)}
          />
          <DatalistShiftNames
            field="production-batch-name"
            data={names}
            value={name}
            onSelect={setName}
          />
        </Stack>

        {/* Adding the first employer here keeps the form; a link to Employers would lose it. */}
        <EmployerSelect
          allowCreate
          value={employerId}
          newDefaults={{ currency: currency || defaultCurrency }}
          onChange={pickEmployer}
        />

        <BatchScheduleFields schedule={schedule} theme="production" />

        <Stack grid cols={2} as="fieldset" classes="w-full">
          <Input
            label={t("fields.item_value")}
            name="batch-item-value"
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            measure={currencySymbol(currency || defaultCurrency)}
            measurePlace="left"
            isError={rateAsked && !itemValue}
            description={rateAsked && !itemValue ? tv("required") : t("fields.item_value_hint")}
            value={itemValue}
            onChange={(e) => setItemValue(e.target.value)}
          />
          <Input
            label={tb("quantity_default")}
            name="batch-quantity"
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            description={tb("quantity_hint")}
            value={defaultQuantity}
            onChange={(e) => setDefaultQuantity(e.target.value)}
          />
        </Stack>
        <CurrencySelect value={currency} onChange={setCurrency} />
      </Stack>

      <Drawer />

      <BatchPreview
        schedule={schedule}
        theme="production"
        summary={`${tb("items", { count: totals.items })} · ${money(totals.gross, { currency })}`}
        renderExtra={(day, on) => {
          const value = quantityOf(day.key);
          const empty = on && toNumber(value) === 0;
          return (
            <input
              id={quantityId(day.key)}
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              aria-label={tb("quantity_for", {
                day: format(day.start, datePattern(dateLocale, "longWeekdayDayMonth"), {
                  locale: dateLocale,
                }),
              })}
              disabled={!on}
              value={value}
              placeholder="0"
              aria-invalid={empty || undefined}
              aria-describedby={empty ? missingId : undefined}
              onChange={(e) =>
                setQuantities((current) => ({ ...current, [day.key]: e.target.value }))
              }
              className={cn(
                "h-11 w-20 rounded-md border bg-transparent px-2 text-right text-ink tabular-nums outline-hidden",
                "focus:border-production disabled:opacity-40",
                empty ? "border-destructive" : "border-border"
              )}
            />
          );
        }}
      />
      {missing > 0 ? (
        <p id={missingId} className="-mt-2 text-xs text-destructive">
          {tb("quantity_missing", { count: missing })}
        </p>
      ) : null}

      <StickyAction>
        <ShiftReviewDialog
          open={review}
          onOpenChange={(open) => (open ? onReview() : setReview(false))}
          formId={FORM_ID}
          theme="production"
          ended={chosen.every((day) => isPast(day.end))}
          gross={totals.gross}
          currency={currency}
          afterTaxes={totals.afterTaxes}
          taxes={taxes}
          saveLabel={tb("save", { count: chosen.length })}
          rows={[
            ...jobRows,
            { label: tb("shifts"), value: chosen.length },
            { label: t("fields.quantity"), value: totals.items },
            { label: t("fields.item_value"), value: money(toNumber(itemValue), { currency }) },
          ]}
        >
          <Button
            type="button"
            variant="primary"
            classes="h-14 w-full rounded-2xl text-base font-semibold"
            disabled={batch.saving}
          >
            {batch.saving ? (
              <>
                <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
                {tb("saving", { count: chosen.length })}
              </>
            ) : (
              tb("review_button", { count: chosen.length })
            )}
          </Button>
        </ShiftReviewDialog>
      </StickyAction>
    </Stack>
  );
}

/** "Start over" mounts the form again, so the prefills from Settings run as on a first visit. */
function Batch() {
  const [round, setRound] = useState(0);
  return <BatchForm key={round} onStartOver={() => setRound((n) => n + 1)} />;
}

export default Batch;
