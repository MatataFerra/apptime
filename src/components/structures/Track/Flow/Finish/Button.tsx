import { useState } from "react";

import { format } from "date-fns";
import { useTranslations } from "next-intl";
import { useInterval } from "usehooks-ts";

import { usualShiftMinutes } from "@/services/Summary";

import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

import { leftRunning, likelyFinish } from "@/utils/helpers/leftRunning";
import { underAMinute } from "@/utils/helpers/underAMinute";
import useDateLocale from "@/hooks/useDateLocale";
import useFinishShift from "@/hooks/useFinishShift";
import useTrack from "@/hooks/useTrack";

const FIELD = "yyyy-MM-dd'T'HH:mm";

type Props = {
  buttonStatus: {
    disabled: boolean;
    apply_variant: boolean;
  };
};

/**
 * Finishing closes the shift for good, so it asks first, like the home's live
 * card. Here it can also end earlier than now, for one left running: after a
 * day on the clock it says so and asks for the time from the start.
 */
function FinishButton({ buttonStatus }: Props) {
  const { finish, discard, finishing } = useFinishShift();
  const t = useTranslations("home.live");
  const ts = useTranslations("shift");
  const locale = useDateLocale();
  const {
    user,
    getShift,
    shiftUnclosed: { shift },
  } = useTrack();
  /** When "Finish" was tapped; null while it isn't asking. */
  const [asked, setAsked] = useState<Date | null>(null);
  /** The finish being typed; null finishes at `asked`. */
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [now, setNow] = useState(() => new Date());
  useInterval(() => setNow(new Date()), 60_000);

  const current = getShift(shift?.id) ?? shift;
  const forgotten = leftRunning(current?.startDate, asked ?? now);
  const notice =
    forgotten && current?.startDate ? (
      <p role="status" className="rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-ink">
        {t("left_running", {
          date: format(new Date(current.startDate), "EEEE d MMM, p", { locale }),
        })}
      </p>
    ) : null;

  function ask() {
    const at = new Date();
    setAsked(at);
    if (current?.startDate && leftRunning(current.startDate, at)) {
      const usual = usualShiftMinutes(user?.shifts?.hourly);
      setTyped(format(likelyFinish(current.startDate, usual), FIELD));
    }
  }

  function close() {
    setAsked(null);
    setTyped(null);
    setError(null);
  }

  // The question goes away by itself if it isn't answered.
  useInterval(close, asked && typed === null ? 6000 : null);

  if (asked) {
    const mistake = underAMinute(current?.startDate, asked);

    function confirm() {
      if (mistake || typed === null) {
        close();
        if (mistake) discard(current);
        else finish(current);
        return;
      }
      const end = new Date(typed);
      if (isNaN(end.valueOf())) return setError(ts("errors.finish_invalid"));
      if (end > new Date()) return setError(t("finish_future"));
      if (end <= new Date(current?.startDate ?? "")) {
        return setError(ts("errors.finish_before_start"));
      }
      close();
      finish(current, end);
    }

    return (
      <div className="flex w-full flex-col gap-2">
        {notice}
        {mistake ? (
          <p role="status" className="text-center text-sm text-ink-muted">
            {t("too_short")}
          </p>
        ) : typed === null ? null : (
          <Input
            name="track-finish"
            type="datetime-local"
            label={ts("fields.finish")}
            max={format(asked, FIELD)}
            value={typed}
            isError={!!error}
            description={error ?? (forgotten ? t("suggested_finish") : undefined)}
            onChange={(e) => {
              setTyped(e.target.value);
              setError(null);
            }}
          />
        )}
        <div
          role="group"
          aria-label={t("confirm")}
          className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-2.5"
        >
          <Button
            type="button"
            variant="outline"
            classes="h-14 w-auto rounded-lg text-base font-semibold"
            onClick={close}
          >
            {t("keep_going")}
          </Button>
          <Button
            type="button"
            variant="primary"
            classes="h-14 w-full rounded-lg px-3 text-base font-semibold"
            onClick={confirm}
          >
            {mistake
              ? t("discard")
              : typed === null
                ? t("finish_at", { time: format(asked, "p", { locale }) })
                : t("finish")}
          </Button>
        </div>
        {mistake || typed !== null ? null : (
          <Button
            type="button"
            variant="ghost"
            size="md"
            classes="w-full text-accent"
            onClick={() => setTyped(format(asked, FIELD))}
          >
            {t("finished_earlier")}
          </Button>
        )}
        {forgotten ? (
          <Button
            type="button"
            variant="ghost"
            size="md"
            classes="w-full text-accent"
            onClick={() => {
              close();
              finish(current);
            }}
          >
            {t("worked_until_now")}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2">
      {notice}
      <Button
        variant="primary"
        classes="h-14 w-full animate-fade-up rounded-lg text-base font-semibold"
        disabled={buttonStatus.disabled || finishing}
        onClick={ask}
      >
        {t("finish")}
      </Button>
    </div>
  );
}

export default FinishButton;
