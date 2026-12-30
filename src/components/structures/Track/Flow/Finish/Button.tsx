import { useState } from "react";

import { format } from "date-fns";
import { useTranslations } from "next-intl";
import { useInterval } from "usehooks-ts";

import Button from "@/components/ui/Button";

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
  const { finish, finishing } = useFinishShift();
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
    return (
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
            finish(getShift(shift?.id) ?? shift);
          }}
        >
          {t("finish_at", { time: format(asked, "p", { locale }) })}
        </Button>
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
