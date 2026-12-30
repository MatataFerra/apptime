import { useTranslations } from "next-intl";

import { PATH_NAMES } from "@/utils/constants/pathnames";

import { HomeCardOption, MonthEarned } from "./Options.lazy";

const OPTIONS = {
  dashboard: PATH_NAMES.DASHBOARD,
  estimate: PATH_NAMES.INCOMES,
  compare: PATH_NAMES.COMPARE,
  taxes: PATH_NAMES.TAXES,
  employers: PATH_NAMES.EMPLOYERS,
  extensions: PATH_NAMES.EXTENSIONS,
} as const;

/** A card of links to other sections, one per row. */
function Options({ items }: { items: (keyof typeof OPTIONS)[] }) {
  const t = useTranslations("modules");

  return (
    <div className="w-full divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {items.map((key) => (
        <HomeCardOption
          key={key}
          title={t(`${key}.title`)}
          path={OPTIONS[key]}
          description={
            key === "dashboard" ? (
              <MonthEarned fallback={t("dashboard.description")} />
            ) : (
              t(`${key}.description`)
            )
          }
        />
      ))}
    </div>
  );
}

export default Options;
