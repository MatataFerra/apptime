"use client";

import { useTranslations } from "next-intl";

/** What a screen reader says for the ✕ of a dialog, sheet or toast. */
function CloseLabel() {
  const t = useTranslations("nav");
  return <span className="sr-only">{t("close")}</span>;
}

export default CloseLabel;
