import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/Button";

import { cn } from "@/utils/helpers/styleMerger";

/**
 * Any address that doesn't exist, in the visitor's language (from the header
 * the proxy sets). Kept at the root, with no catch-all page calling
 * notFound(): that way the server draws it. Thrown from a page, Next draws it
 * in the browser, where the layout's theme script doesn't run.
 */
export default async function NotFound() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("not_found")]);

  return (
    <main
      lang={locale}
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6"
    >
      <div className="flex flex-col gap-3">
        <h1 className="display-title text-5xl text-balance text-ink">{t("title")}</h1>
        <p className="text-ink-muted">{t("body")}</p>
      </div>
      <Link
        href={`/${locale}`}
        className={cn(buttonVariants({ variant: "primary", size: "lg" }), "w-full")}
      >
        {t("home")}
      </Link>
    </main>
  );
}
