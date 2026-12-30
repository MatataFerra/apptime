"use client";

import { type PropsWithChildren, type ReactNode, useRef, useState } from "react";

import type { Hourly, Production } from "@prisma/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import api from "@/services/Api/Shift";
import Toast from "@/services/Toast";

import TableDialogEditShift from "@/components/structures/Dashboard/Table/Dialog/Edit";
import { useSalaryItemEdits } from "@/components/structures/Dashboard/Table/Dialog/store/salaryItemEdits";
import Button from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/Dialog";

import { invalidateShiftQueries } from "@/utils/helpers/invalidateShiftQueries";
import useDashboard from "@/hooks/useDashboard";
import useDateLocale from "@/hooks/useDateLocale";

import { useTableStore } from "@/store/useTableStore";

type Props = PropsWithChildren<{
  title: string;
  shift: Hourly | Production;
  content: ReactNode;
  type: "hourly" | "production";
  /** Takes the shift off the list, once the server confirms it's gone. */
  delete: (id: number) => void;
}>;

function TableDialog({ title, content, shift, type, children, delete: deleteShift }: Props) {
  const { setStep, step } = useTableStore((state) => state);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { user } = useDashboard();
  const { reset } = useSalaryItemEdits();
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations("dashboard.dialog");
  const locale = useDateLocale();

  // Closed while deleting: the answer goes in a toast instead.
  const isOpen = useRef(false);

  const {
    mutate,
    isPending,
    isError,
    reset: clearError,
  } = useMutation({
    // Offline it fails and says so, instead of waiting for a connection.
    networkMode: "always",
    mutationFn: async () => {
      const result =
        type === "hourly"
          ? await api.deleteHourly({ id: shift.id })
          : await api.deleteProduction({ id: shift.id });
      // The API answers a refused delete with `response: false`; it doesn't throw.
      if (!result?.response) throw new Error("Shift not deleted");
    },

    onSuccess: () => {
      deleteShift(shift.id);
      Toast({
        type: "success",
        message: t("deleted"),
        duration: 2000,
      });
      router.refresh();
    },

    onError: () => {
      if (isOpen.current) return;
      Toast({
        type: "error",
        message: t("delete_failed"),
        description: t("delete_failed_description"),
        duration: 6000,
      });
    },

    onSettled: () => {
      invalidateShiftQueries(queryClient);
    },
  });

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(open) => {
          const { unsaved, setLeaving } = useTableStore.getState();
          // A tap outside the form isn't a decision to lose what's in it.
          if (!open && unsaved) return setLeaving("close");

          setOpen(open);
          isOpen.current = open;
          if (open) {
            // Here and not on close, where the form would swap while it fades out.
            setStep("info");
          } else {
            reset();
            if (isError) clearError();
            setConfirmDelete(false);
          }
        }}
      >
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent className="max-h-[90dvh] gap-5 overflow-y-auto p-5">
          {step === "info" ? (
            <>
              <DialogHeader className="text-left">
                <DialogTitle>{shift.name || title}</DialogTitle>
                <DialogDescription>
                  {format(new Date(shift.startDate), "PPPP", { locale })}
                </DialogDescription>
              </DialogHeader>
              {content}
              {/* In the dialog, not in a toast: that one would cover the button to try again. */}
              {isError ? (
                <p role="alert" className="text-sm text-destructive">
                  <span className="font-semibold">{t("delete_failed")}.</span>{" "}
                  {t("delete_failed_description")}
                </p>
              ) : null}
              <DialogFooter className="grid grid-cols-2 gap-2.5 sm:space-x-0">
                {confirmDelete ? (
                  <>
                    <Button
                      type="button"
                      size="lg"
                      variant="outline"
                      classes="w-full"
                      disabled={isPending}
                      onClick={() => {
                        clearError();
                        setConfirmDelete(false);
                      }}
                    >
                      {t("keep")}
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      variant="danger"
                      classes="w-full"
                      disabled={isPending}
                      onClick={() => mutate()}
                    >
                      {isPending ? t("deleting") : t("confirm_delete")}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="lg"
                      variant="ghost"
                      classes="w-full text-destructive"
                      onClick={() => setConfirmDelete(true)}
                    >
                      {t("delete")}
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      variant="primary"
                      classes="w-full"
                      onClick={() => setStep("edit")}
                    >
                      {t("edit")}
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader className="text-left">
                <DialogTitle>{t("edit_title")}</DialogTitle>
                <DialogDescription>{t("edit_description")}</DialogDescription>
              </DialogHeader>
              <TableDialogEditShift shift={shift} user={user} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default TableDialog;
