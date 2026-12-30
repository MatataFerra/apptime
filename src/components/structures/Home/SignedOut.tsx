import { useId } from "react";

import { useTranslations } from "next-intl";

import { buttonVariants } from "@/components/ui/Button";

import { PATH_NAMES } from "@/utils/constants/pathnames";

import { Link } from "@/i18n/navigation";

/** Home without an account: what the app keeps for you and how to get in, instead of a week of zeros. */
function SignedOut() {
  const t = useTranslations("home.signed_out");
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      data-testid="signed-out"
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-lg font-semibold text-balance text-ink">
          {t("title")}
        </h2>
        <p className="text-[0.9375rem] text-pretty text-ink-muted">{t("description")}</p>
      </div>
      <div className="flex flex-col gap-2.5">
        <Link href={PATH_NAMES.REGISTER} className={buttonVariants({ variant: "primary" })}>
          {t("register")}
        </Link>
        <Link href={PATH_NAMES.LOGIN} className={buttonVariants({ variant: "outline" })}>
          {t("log_in")}
        </Link>
      </div>
      <p className="text-[0.8125rem] text-pretty text-ink-muted">{t("no_account")}</p>
    </section>
  );
}

export default SignedOut;
