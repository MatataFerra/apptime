"use client";

import { useSyncExternalStore } from "react";

import { ChartColumn, Package, Timer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";

import PhonePreview from "@/components/structures/Desktop/PhonePreview";
import Suscribe from "@/components/structures/Desktop/Suscribe";
import { LogoMark } from "@/components/ui/Logo";

import { LANGUAGE_NAMES, SUPPORTED_LOCALES } from "@/utils/constants";
import { MODULE_THEMES, type ModuleTheme } from "@/utils/constants/modules";
import { PATH_NAMES } from "@/utils/constants/pathnames";
import { cn } from "@/utils/helpers/styleMerger";

import { Link } from "@/i18n/navigation";

const FEATURES: { key: "track" | "pieces" | "pay"; theme: ModuleTheme; icon: typeof Timer }[] = [
  { key: "track", theme: "track", icon: Timer },
  { key: "pieces", theme: "production", icon: Package },
  { key: "pay", theme: "insight", icon: ChartColumn },
];

function subscribeToNothing() {
  return () => {};
}

function readOrigin() {
  return window.location.origin;
}

/**
 * Where desktop browsers land: the app only runs on phones, so this says so
 * and hands the link over with a QR code. The code is the one thing to do
 * here; the features and the desktop waiting list stay quieter than it.
 */
function Compatibility() {
  const t = useTranslations("no_mobile");
  const locale = useLocale();
  const url = useSyncExternalStore(subscribeToNothing, readOrigin, () => "");

  return (
    <div className="flex min-h-dvh flex-col bg-background text-ink">
      <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_42%]">
        {/* The left edge lines up with the waiting list strip below. */}
        <div className="flex flex-col px-6 sm:px-8 lg:pl-[max(2rem,calc((100vw-80rem)/2))]">
          <header className="flex items-center justify-between gap-6 py-6">
            <span className="flex items-center gap-2">
              <LogoMark className="size-8" />
              <span className="font-logo text-2xl leading-none font-extrabold tracking-[-0.03em]">
                casualapp
              </span>
            </span>
            <nav aria-label={t("language")} className="flex gap-4 text-sm">
              {SUPPORTED_LOCALES.map((option) => (
                <Link
                  key={option}
                  href={PATH_NAMES.NO_MOBILE}
                  locale={option}
                  lang={option}
                  hrefLang={option}
                  aria-current={option === locale ? "true" : undefined}
                  className={cn(
                    "rounded-sm py-1 underline-offset-4",
                    option === locale
                      ? "font-semibold text-ink"
                      : "text-ink-muted hover:text-ink hover:underline"
                  )}
                >
                  {LANGUAGE_NAMES[option]}
                </Link>
              ))}
            </nav>
          </header>

          <main className="my-auto flex max-w-xl flex-col gap-9 pt-6 pb-12">
            <div className="flex flex-col gap-5">
              <h1 className="display-title text-[clamp(3rem,5.2vw,5rem)] leading-[0.9] text-balance">
                {t("title")}
              </h1>
              <p className="max-w-lg text-lg leading-relaxed text-pretty text-ink-muted">
                {t("body")}
              </p>
            </div>

            <section className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {/* White in both themes, with its own quiet zone, so any camera reads it. */}
              <div className="size-46 shrink-0 overflow-hidden rounded-xl border border-border bg-white">
                {url ? (
                  <QRCodeSVG
                    value={url}
                    level="M"
                    marginSize={4}
                    fgColor="#14211c"
                    bgColor="#ffffff"
                    title={t("scan")}
                    className="size-full"
                  />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <h2 className="text-xl leading-snug font-semibold text-balance">{t("scan")}</h2>
                <p className="text-ink-muted">{t("scan_hint")}</p>
                {url ? (
                  <p className="mt-2 text-ink-muted">
                    {t("or_visit")}{" "}
                    <span className="font-semibold break-all text-ink select-all">
                      {url.replace(/^https?:\/\//, "")}
                    </span>
                  </p>
                ) : null}
              </div>
            </section>

            <ul className="flex flex-col gap-2.5">
              {FEATURES.map(({ key, theme, icon: Icon }) => (
                <li key={key} className="flex items-start gap-3 text-[0.9375rem] leading-6">
                  <Icon
                    className={cn("mt-0.5 size-5 shrink-0", MODULE_THEMES[theme].text)}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="flex flex-wrap gap-x-2">
                    <span className="font-semibold">{t(`feature_${key}`)}</span>
                    <span className="text-ink-muted">{t(`feature_${key}_hint`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </main>
        </div>

        <PhonePreview />
      </div>

      <Suscribe />
    </div>
  );
}

export default Compatibility;
