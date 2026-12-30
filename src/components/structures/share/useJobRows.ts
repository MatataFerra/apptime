import { useTranslations } from "next-intl";

import type { ReviewRow } from "@/components/structures/share/ShiftReviewDialog";

import useEmployers from "@/hooks/useEmployers";

/**
 * Who the shift is for, first in every review: the job, if it has a name,
 * and the employer. "None" only shows to someone who has employers: they
 * may have forgotten to pick one.
 */
function useJobRows(
  name?: string | null,
  employerId?: number | null,
  { enabled = true } = {}
): ReviewRow[] {
  const t = useTranslations("shift.fields");
  const { employers, byId } = useEmployers({ enabled });
  const job = name?.trim();
  const employer = employerId ? byId.get(employerId)?.name : undefined;

  return [
    ...(job ? [{ label: t("job"), value: job }] : []),
    ...(employer || employers.length > 0
      ? [{ label: t("employer"), value: employer ?? t("no_employer") }]
      : []),
  ];
}

export default useJobRows;
