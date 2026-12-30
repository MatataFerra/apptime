"use client";

import { type FormEvent, useMemo, useState } from "react";

import { isPast } from "date-fns";
import { LoaderCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { withContributions } from "@/services/Contribution/math";
import Pay from "@/services/Pay";
import ShiftService from "@/services/Shift";
import { formatHours } from "@/services/Summary";

import type { SavedEmployer } from "@/types";

import Drawer from "@/components/modules/FastCharge/Drawer";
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
import { showField } from "@/utils/helpers/showField";
import useDefaultEmployer from "@/hooks/useDefaultEmployer";
import useHourlyShifts from "@/hooks/useHourlyShifts";
import useMoney, { useCurrency } from "@/hooks/useMoney";
import useProductionShifts from "@/hooks/useProductionShifts";
import useShiftNames from "@/hooks/useShiftNames";
import useUser from "@/hooks/useUser";

import onCreateHourlyBatch from "@/server-actions/hourly-batch";
import { DRAFT_KEYS } from "@/store/draftStorage";
import { useHourlyTaxesOrContributionsStore } from "@/store/useTaxOrContributionStore";

const FORM_ID = "fast-charge-batch";
const DRAFT_KEY = DRAFT_KEYS.FAST_CHARGE_BATCH;

type Draft = {
  name: string;
  employerId: number | null;
  currency: string | null;
  typedRate: string | null;
  typedBreaks: string | null;
  schedule: ScheduleDraft;
};

/**
 * Fast charge for a stretch of days: the first shift's hours, repeated on the
 * chosen weekdays until a date. Any day can get its own hours (a shorter
 * Saturday) or be left out before saving, and
 * days that run into a saved shift are never saved twice.
 */
function BatchForm({ onStartOver }: { onStartOver: () => void }) {
  const t = useTranslations("shift");
  const language = useLocale();
  const tb = useTranslations("shift.batch");
  const tv = useTranslations("validation");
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
  /** null until typed: the value saved in Settings shows instead. */
  const [typedRate, setHourValue] = useState<string | null>(saved?.typedRate ?? null);
  /** Tapped "Review" with the rate empty. */
  const [rateAsked, setRateAsked] = useState(false);
  const [typedBreaks, setUnpaidBreaks] = useState<string | null>(saved?.typedBreaks ?? null);
  const [review, setReview] = useState(false);
  const batch = useBatchSave("hourly");
  const schedule = useBatchSchedule(saved?.schedule);
  const { chosen } = schedule;

  const jobRows = useJobRows(name, employerId);
  const { names } = useShiftNames({ hourly, production }, name);
  const setWriting = useDatalistStore((state) => state.setWriting);

  const {
    taxesModule: { clear: clearTaxes, salaryElement: taxes },
    contributionsModule: { clear: clearContributions, salaryElement: contributions },
  } = useHourlyTaxesOrContributionsStore((state) => state);

  // The rate and breaks saved in Settings, until the user types their own.
  const savedRate = user?.config?.hourValue;
  const savedBreaks = user?.config?.unpaidBreaks;
  const hourValue = typedRate ?? (savedRate ? String(savedRate) : "");
  const unpaidBreaks = typedBreaks ?? (savedBreaks ? String(savedBreaks) : "");

  const totals = useMemo(() => {
    const rate = toNumber(hourValue);
    const breaks = toNumber(unpaidBreaks);
    let minutes = 0;
    let gross = 0;

    for (const day of chosen) {
      const shift = {
        startDate: day.start.toString(),
        endDate: day.end.toString(),
        isPublicHoliday: false,
        publicHolidayWorked: false,
        hourValue: rate,
        unpaidBreaks: breaks,
      };
      const worked = (day.end.getTime() - day.start.getTime()) / 60000;
      minutes += worked > breaks ? worked - breaks : worked;
      gross += new ShiftService(shift).calculateEarnings();
    }

    // Holiday pay and the like go on top.
    gross = withContributions(Math.round(gross * 100) / 100, contributions);
    return { minutes, gross, afterTaxes: Pay.afterTax(gross, taxes) };
  }, [chosen, hourValue, unpaidBreaks, taxes, contributions]);

  /** Picking an employer (by hand or the default from Settings) brings its rate and currency. */
  function pickEmployer(employer: SavedEmployer | null) {
    setEmployerId(employer?.id ?? null);
    if (!employer) return;
    if (employer.defaultRate != null) setHourValue(String(employer.defaultRate));
    if (employer.defaultCurrency) setCurrency(employer.defaultCurrency);
  }
  useDefaultEmployer(employerId, (employer) => {
    if (!restored) pickEmployer(employer);
  });

  function reset() {
    setName("");
    setEmployerId(null);
    setCurrency(null);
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
    { name, employerId, currency, typedRate, typedBreaks, schedule: schedule.draft },
    !!(name || schedule.start || schedule.finish)
  );

  /** Opens the review, or marks what's missing and goes to the first one. */
  function onReview() {
    if (!hourValue) {
      setRateAsked(true);
      showField("batch-rate");
    }
    // Last, so a missing date (higher up) ends up focused.
    if (schedule.check() && hourValue) setReview(true);
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    if (batch.saving || chosen.length === 0) return;
    setReview(false);

    await batch.run(
      chosen.length,
      () =>
        onCreateHourlyBatch({
          name: name.trim() || null,
          hourValue: toNumber(hourValue),
          unpaidBreaks: toNumber(unpaidBreaks),
          currency,
          employerId,
          taxes,
          contributions,
          shifts: toShiftDates(chosen),
        }),
      reset
    );
  }

  // Days with their own hours that are still going to be saved.
  const ownHours = chosen.filter((day) => schedule.edited.has(day.key)).length;
  const hoursText = formatHours(totals.minutes, language, 2);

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
            onKeyDown={() => setWriting("fast-batch-name")}
            onChange={(e) => setName(e.target.value)}
          />
          <DatalistShiftNames
            field="fast-batch-name"
            data={names}
            value={name}
            onSelect={setName}
          />
        </Stack>

        {/* Adding the first employer here keeps the form; a link to Employers would lose it. */}
        <EmployerSelect
          allowCreate
          value={employerId}
          newDefaults={{ rate: toNumber(hourValue) || null, currency: currency || defaultCurrency }}
          onChange={pickEmployer}
        />

        <BatchScheduleFields schedule={schedule} theme="fast" />

        <Input
          label={t("fields.hourly_rate")}
          name="batch-rate"
          type="number"
          step="any"
          min={0}
          measure={currencySymbol(currency || defaultCurrency)}
          measurePlace="left"
          isError={rateAsked && !hourValue}
          description={rateAsked && !hourValue ? tv("required") : undefined}
          value={hourValue}
          onChange={(e) => setHourValue(e.target.value)}
        />
        <CurrencySelect value={currency} onChange={setCurrency} />
        <Input
          label={t("fields.unpaid_breaks")}
          name="batch-breaks"
          measure={t("minutes_unit")}
          type="number"
          min={0}
          value={unpaidBreaks}
          onChange={(e) => setUnpaidBreaks(e.target.value)}
        />
      </Stack>

      <Drawer />

      <BatchPreview
        schedule={schedule}
        theme="fast"
        editTimes
        summary={`${hoursText} · ${money(totals.gross, { currency })}`}
      />

      <StickyAction>
        <ShiftReviewDialog
          open={review}
          onOpenChange={(open) => (open ? onReview() : setReview(false))}
          formId={FORM_ID}
          theme="fast"
          ended={chosen.every((day) => isPast(day.end))}
          gross={totals.gross}
          currency={currency}
          afterTaxes={totals.afterTaxes}
          taxes={taxes}
          saveLabel={tb("save", { count: chosen.length })}
          rows={[
            ...jobRows,
            { label: tb("shifts"), value: chosen.length },
            { label: t("fields.time_worked"), value: hoursText },
            ...(ownHours > 0
              ? [{ label: tb("hours"), value: tb("edited_days", { count: ownHours }) }]
              : []),
            { label: t("fields.hourly_rate"), value: money(toNumber(hourValue), { currency }) },
            ...(toNumber(unpaidBreaks)
              ? [
                  {
                    label: t("fields.unpaid_breaks"),
                    value: t("minutes", { count: toNumber(unpaidBreaks) }),
                  },
                ]
              : []),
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
