"use client";

import { useTranslations } from "next-intl";

/** Says the form came back with what was typed before, and offers a clean one. */
function DraftNotice({ onStartOver }: { onStartOver: () => void }) {
  const t = useTranslations("shift.draft");

  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-xl bg-surface-sunken pl-3.5 text-sm">
      <p className="py-2 text-ink-muted">{t("restored")}</p>
      <button
        type="button"
        onClick={onStartOver}
        className="min-h-11 shrink-0 rounded-xl px-3.5 font-semibold text-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        {t("start_over")}
      </button>
    </div>
  );
}

export default DraftNotice;
