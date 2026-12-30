"use client";

import { useId } from "react";

import { useTranslations } from "next-intl";

import { ChoicePopover } from "@/components/ui/Choice";
import OptionCard from "@/components/ui/OptionCard";

import { CURRENCIES } from "@/utils/constants/currencies";
import { PATH_NAMES } from "@/utils/constants/pathnames";
import useCurrencyName from "@/hooks/useCurrencyName";
import { useCurrency } from "@/hooks/useMoney";
import usePreferences from "@/hooks/usePreferences";

const WAYS = [
  { path: PATH_NAMES.TRACK, key: "track" },
  { path: PATH_NAMES.FAST_CHARGE, key: "fast_charge" },
  { path: PATH_NAMES.PRODUCTION, key: "production" },
] as const;

/**
 * Home before the first shift: the currency to be paid in (it defaults to
 * USD, so better asked before anything is saved in it) and the three ways
 * to log work, each with when to use it.
 */
function FirstShift() {
  const t = useTranslations("home.first");
  const tm = useTranslations("modules");
  const { save } = usePreferences();
  const currency = useCurrency();
  const currencyName = useCurrencyName();
  const titleId = useId();
  const currencyId = useId();

  return (
    <section
      aria-labelledby={titleId}
      data-testid="first-shift"
      className="overflow-hidden rounded-xl border border-border bg-surface"
    >
      <div className="flex flex-col gap-1 px-4 pt-4 pb-3.5">
        <h2 id={titleId} className="text-lg font-semibold text-ink">
          {t("title")}
        </h2>
        <p className="text-[0.9375rem] text-pretty text-ink-muted">{t("description")}</p>
      </div>
      <div className="flex min-h-14 items-center justify-between gap-3 border-t border-border px-4 py-2">
        <label htmlFor={currencyId} className="shrink-0 text-[0.9375rem] text-ink">
          {t("paid_in")}
        </label>
        <ChoicePopover
          id={currencyId}
          label={t("paid_in")}
          value={currency}
          options={CURRENCIES.map((c) => ({
            value: c.code as string,
            label: `${c.code} · ${currencyName(c.code)}`,
          }))}
          onChange={(code) => save({ currency: code })}
        />
      </div>
      <nav
        aria-label={t("ways")}
        className="flex flex-col divide-y divide-border border-t border-border"
      >
        {WAYS.map(({ path, key }) => (
          <OptionCard
            key={path}
            path={path}
            title={tm(`${key}.title`)}
            description={t(`ways_hint.${key}`)}
          />
        ))}
      </nav>
    </section>
  );
}

export default FirstShift;
