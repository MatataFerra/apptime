import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/Button";

import { PATH_NAMES } from "@/utils/constants/pathnames";
import { cn } from "@/utils/helpers/styleMerger";

import { Link } from "@/i18n/navigation";

/** A page that doesn't exist, in the visitor's language. */
export default async function NotFound() {
  const t = await getTranslations("not_found");

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-3">
        <h1 className="display-title text-5xl text-balance text-ink">{t("title")}</h1>
        <p className="text-ink-muted">{t("body")}</p>
      </div>
      <Link
        href={PATH_NAMES.HOME}
        className={cn(buttonVariants({ variant: "primary", size: "lg" }), "w-full")}
      >
        {t("home")}
      </Link>
    </main>
  );
}
