"use client";

import { useTranslations } from "next-intl";

import { useSalaryItemEdits } from "@/components/structures/Dashboard/Table/Dialog/store/salaryItemEdits";
import Button from "@/components/ui/Button";
import { DialogClose, DialogFooter } from "@/components/ui/Dialog";

import { useTableStore } from "@/store/useTableStore";

/** Leaving with changes asks first, stuck to the bottom of the dialog: the form scrolls. */
function Footer() {
  const { setStep, unsaved, setUnsaved, leaving, setLeaving } = useTableStore((state) => state);
  const { reset } = useSalaryItemEdits();
  const t = useTranslations("dashboard.dialog");

  if (leaving) {
    const discard = (
      <Button
        type="button"
        size="lg"
        variant="danger"
        classes="w-full px-3"
        onClick={() => {
          // Before the dialog hears about it, or it would ask again.
          setUnsaved(false);
          if (leaving === "close") return;
          reset();
          setStep("info");
        }}
      >
        {t("discard")}
      </Button>
    );

    return (
      <div
        role="group"
        aria-labelledby="unsaved-changes"
        className="sticky -bottom-5 z-10 -mx-5 -mb-5 flex flex-col gap-3 border-t border-border bg-surface p-5"
      >
        <p id="unsaved-changes" role="alert" className="text-sm font-medium text-ink">
          {t("unsaved")}
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            size="lg"
            variant="outline"
            classes="w-full px-3"
            autoFocus
            onClick={() => setLeaving(null)}
          >
            {t("keep_editing")}
          </Button>
          {leaving === "close" ? <DialogClose asChild>{discard}</DialogClose> : discard}
        </div>
      </div>
    );
  }

  return (
    <DialogFooter className="grid w-full grid-cols-2 gap-2.5 sm:space-x-0">
      <Button
        type="button"
        size="lg"
        variant="outline"
        classes="w-full"
        onClick={() => (unsaved ? setLeaving("back") : setStep("info"))}
      >
        {t("back")}
      </Button>
      <Button type="submit" size="lg" variant="primary" classes="w-full">
        {t("save_changes")}
      </Button>
    </DialogFooter>
  );
}

export default Footer;
