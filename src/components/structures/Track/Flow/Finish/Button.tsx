import { useState } from "react";

import { format } from "date-fns";
import { useTranslations } from "next-intl";
import { useInterval } from "usehooks-ts";

import Button from "@/components/ui/Button";

import { underAMinute } from "@/utils/helpers/underAMinute";
import useDateLocale from "@/hooks/useDateLocale";
import useFinishShift from "@/hooks/useFinishShift";
import useTrack from "@/hooks/useTrack";

type Props = {
  buttonStatus: {
    disabled: boolean;
    apply_variant: boolean;
  };
};

/** Finishing closes the shift for good, so it asks first, like the home's live card. */
function FinishButton({ buttonStatus }: Props) {
  const { finish, discard, finishing } = useFinishShift();
  const t = useTranslations("home.live");
  const locale = useDateLocale();
  const {
    getShift,
    shiftUnclosed: { shift },
  } = useTrack();
  /** When "Finish" was tapped; null while it isn't asking. */
  const [asked, setAsked] = useState<Date | null>(null);

  // The question goes away by itself if it isn't answered.
  useInterval(() => setAsked(null), asked ? 6000 : null);

  if (asked) {
    const current = getShift(shift?.id) ?? shift;
    const mistake = underAMinute(current?.startDate, asked);
    return (
      <div className="flex w-full flex-col gap-2">
        {mistake ? (
          <p role="status" className="text-center text-sm text-ink-muted">
            {t("too_short")}
          </p>
        ) : null}
        <div
          role="group"
          aria-label={t("confirm")}
          className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-2.5"
        >
          <Button
            type="button"
            variant="outline"
            classes="h-14 w-auto rounded-lg text-base font-semibold"
            onClick={() => setAsked(null)}
          >
            {t("keep_going")}
          </Button>
          <Button
            type="button"
            variant="primary"
            classes="h-14 w-full rounded-lg px-3 text-base font-semibold"
            onClick={() => {
              setAsked(null);
              if (mistake) discard(current);
              else finish(current);
            }}
          >
            {mistake ? t("discard") : t("finish_at", { time: format(asked, "p", { locale }) })}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Button
      variant="primary"
      classes="h-14 w-full animate-fade-up rounded-lg text-base font-semibold"
      disabled={buttonStatus.disabled || finishing}
      onClick={() => setAsked(new Date())}
    >
      {t("finish")}
    </Button>
  );
}

export default FinishButton;
