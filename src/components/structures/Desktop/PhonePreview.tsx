import { ChevronRight, Square } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import {
  BarSlot,
  calendarDays,
  DayDate,
  EmptyBar,
  SOURCE_COLOR,
} from "@/components/structures/Home/WeekSummary/shared";
import { LogoMark } from "@/components/ui/Logo";

import { MODULE_THEMES, MODULES } from "@/utils/constants/modules";
import { PATH_NAMES } from "@/utils/constants/pathnames";
import { cn } from "@/utils/helpers/styleMerger";

/** Monday to Sunday 18 October: six shifts, and Sunday's still running. */
const WEEK_START = new Date(2026, 9, 12);
const TODAY = new Date(2026, 9, 18);
const BARS: { source: keyof typeof SOURCE_COLOR; height: number }[][] = [
  [{ source: "track", height: 70 }],
  [
    { source: "track", height: 52 },
    { source: "production", height: 24 },
  ],
  [{ source: "track", height: 80 }],
  [{ source: "production", height: 46 }],
  [{ source: "track", height: 64 }],
  [],
  [],
];

const MODULE_TILES = [
  { path: PATH_NAMES.TRACK, key: "track" },
  { path: PATH_NAMES.FAST_CHARGE, key: "fast_charge" },
  { path: PATH_NAMES.PRODUCTION, key: "production" },
] as const;

/**
 * A static picture of Home with a shift running, on a phone. Decorative.
 * Drawn at a real phone's width (390px) with Home's own pieces and scaled
 * down, so it keeps the app's proportions. On short windows the phone runs
 * off the bottom of the panel instead of making the page taller.
 */
function PhonePreview() {
  const t = useTranslations("no_mobile.preview");
  const tl = useTranslations("home.live");
  const tw = useTranslations("home.week");
  const ts = useTranslations("home.sections");
  const tm = useTranslations("modules");
  const locale = useLocale();

  return (
    <div
      aria-hidden="true"
      className="relative hidden overflow-hidden bg-track-soft select-none lg:block"
    >
      <div className="absolute top-[max(3rem,calc(50%-21rem))] left-1/2 h-[42rem] w-[20.75rem] -translate-x-1/2 rounded-[3.25rem] bg-[#14211c] p-2.5 shadow-float ring-1 ring-white/10">
        <div className="relative size-full overflow-hidden rounded-[2.625rem] bg-background">
          <div className="absolute top-2.5 left-1/2 z-10 h-6 w-22 -translate-x-1/2 rounded-full bg-[#14211c]" />

          <div className="flex w-[390px] origin-top-left scale-[0.8] flex-col gap-4 px-4 pt-14 text-ink">
            <div className="flex items-center justify-between">
              <span className="flex flex-col gap-[5px] pl-1">
                <span className="h-0.5 w-[18px] rounded-full bg-ink" />
                <span className="h-0.5 w-[18px] rounded-full bg-ink" />
                <span className="h-0.5 w-[18px] rounded-full bg-ink" />
              </span>
              <span className="flex items-center gap-1.5">
                <LogoMark className="size-7" />
                <span className="font-logo text-[1.375rem] leading-none font-extrabold tracking-[-0.03em]">
                  casualapp
                </span>
              </span>
            </div>

            <div className="flex items-end justify-between gap-3 pt-2">
              <span className="flex flex-col gap-1">
                <span className="text-[1.0625rem] text-ink-muted">{t("date")}</span>
                <span className="display-title text-[5.25rem] leading-[0.85]">18</span>
              </span>
              <span className="mb-1.5 max-w-[11rem] text-right text-[1.0625rem] text-pretty text-ink-muted">
                {t("greeting")}
              </span>
            </div>

            <div className="flex flex-col gap-3 rounded-xl bg-track p-4 text-on-module">
              <div className="flex items-center gap-3.5">
                <span className="relative flex size-2.5 shrink-0">
                  <span className="absolute size-full animate-ping rounded-full bg-live opacity-70 motion-reduce:animate-none dark:bg-on-module" />
                  <span className="relative size-2.5 rounded-full bg-live dark:bg-on-module" />
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-[0.8125rem] font-medium">{t("since")}</span>
                  <span className="flex items-baseline gap-2.5">
                    <span className="figure text-[1.75rem] leading-none">
                      3<span className="mr-[0.15em] text-[0.6em]">h</span>
                      24<span className="text-[0.6em]">m</span>
                    </span>
                    <span className="text-sm">{tl("so_far", { amount: "$85" })}</span>
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0" />
              </div>
              <span className="flex h-11 items-center justify-center gap-2 rounded-xl bg-on-module/15 text-sm font-semibold">
                <Square className="size-3.5 fill-current" />
                {tl("finish")}
              </span>
            </div>

            <div className="flex flex-col gap-5 rounded-xl bg-surface-inverse px-5 pt-5 pb-4.5 text-ink-inverse">
              <span className="flex items-baseline justify-between text-[0.8125rem] text-ink-inverse/70">
                <span className="font-medium text-ink-inverse/85">{tw("title")}</span>
                <span className="tabular-nums">{t("range")}</span>
              </span>
              <span className="-mt-1 flex flex-col gap-1">
                <span className="figure text-[2.5rem] leading-none text-live">$612</span>
                <span className="text-[0.8125rem] text-ink-inverse/70">{tw("earned")}</span>
              </span>
              <div className="grid grid-cols-7 gap-2">
                {calendarDays(WEEK_START, TODAY, locale).map(({ key, ...date }, i) => (
                  <span key={key} className="flex flex-col items-center gap-2">
                    <BarSlot>
                      {BARS[i].length > 0 ? (
                        <span className="flex h-full flex-col-reverse justify-start">
                          {BARS[i].map(({ source, height }, segment) => (
                            <span
                              key={source}
                              className={cn(
                                SOURCE_COLOR[source],
                                segment === 0 && "rounded-b-md",
                                segment === BARS[i].length - 1 && "rounded-t-md"
                              )}
                              style={{ height: `${height}%` }}
                            />
                          ))}
                        </span>
                      ) : (
                        <EmptyBar />
                      )}
                    </BarSlot>
                    <DayDate {...date} />
                  </span>
                ))}
              </div>
              <span className="flex items-baseline gap-5 border-t border-ink-inverse/10 pt-3.5 text-[0.8125rem] text-ink-inverse/70">
                <span>
                  <span className="mr-1.5 figure text-lg leading-none text-ink-inverse">26h</span>
                  {tw("worked")}
                </span>
                <span>
                  <span className="mr-1.5 figure text-lg leading-none text-ink-inverse">6</span>
                  {tw("shifts", { count: 6 })}
                </span>
              </span>
            </div>

            <span className="mt-2 -mb-1.5 px-1 text-sm font-medium text-ink-muted">
              {ts("log_work")}
            </span>
            <div className="grid grid-cols-3 gap-3">
              {MODULE_TILES.map(({ path, key }) => {
                const { theme, icon: Icon } = MODULES[path];
                return (
                  <span
                    key={key}
                    className={cn(
                      "flex min-h-28 flex-col justify-between gap-5 rounded-xl p-4",
                      MODULE_THEMES[theme].soft,
                      MODULE_THEMES[theme].ink
                    )}
                  >
                    <Icon className="size-6" strokeWidth={1.75} />
                    <span className="text-[0.9375rem] font-semibold">{tm(`${key}.title`)}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PhonePreview;
