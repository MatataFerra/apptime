"use client";

import { type FormEvent, useState } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";

import Toast from "@/services/Toast";

import useOverlap from "@/components/structures/ShiftForms/useOverlap";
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
import Input from "@/components/ui/Input";

import { invalidateShiftQueries } from "@/utils/helpers/invalidateShiftQueries";
import useDateLocale from "@/hooks/useDateLocale";
import useTrack from "@/hooks/useTrack";

import onUpdateTrackStart from "@/server-actions/update-track-start";

const FIELD = "yyyy-MM-dd'T'HH:mm";

type Props = { shiftId: number; start: Date };

function StartForm({ shiftId, start, onClose }: Props & { onClose: () => void }) {
  const t = useTranslations("track.start_time");
  const ts = useTranslations("shift");
  const queryClient = useQueryClient();
  const { updateShift } = useTrack();
  const [opened] = useState(() => format(start, FIELD));
  const [value, setValue] = useState(opened);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only an earlier start takes up new time.
  const overlap = useOverlap(value, start.toString(), shiftId);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving || overlap) return;
    if (value === opened) return onClose();

    const next = new Date(value);
    if (isNaN(next.valueOf())) return setError(t("missing"));
    if (next > new Date()) return setError(t("future"));

    setSaving(true);
    const startDate = next.toString();
    const result = await onUpdateTrackStart({ id: shiftId, startDate }).catch(() => null);
    setSaving(false);

    if (!result?.response) return setError(result?.overlap ? ts("overlap") : t("failed"));

    updateShift({ id: shiftId, startDate });
    invalidateShiftQueries(queryClient);
    Toast({ type: "success", message: t("saved") });
    onClose();
  }

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={onSubmit}>
      <Input
        name="track-start"
        type="datetime-local"
        label={ts("fields.start")}
        max={format(new Date(), FIELD)}
        value={value}
        isError={!!(overlap || error)}
        description={overlap ?? error ?? undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
      />
      <DialogFooter className="grid grid-cols-2 gap-2.5 sm:space-x-0">
        <Button type="button" variant="outline" size="lg" classes="w-full" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button type="submit" variant="primary" size="lg" classes="w-full" disabled={saving}>
          {saving ? t("saving") : t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** "Started at 9:05", and the way to correct it when the shift was started late. */
function StartTime({ shiftId, start }: Props) {
  const t = useTranslations("track");
  const locale = useDateLocale();
  const [open, setOpen] = useState(false);
  const started = t("monitor.started", { time: format(start, "p", { locale }) });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`${started}. ${t("start_time.change")}`}
          className="hit-y relative -mr-1.5 flex h-8 items-center gap-1.5 rounded-md px-1.5 text-sm text-ink-muted transition-colors hover:text-ink"
        >
          {started}
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="gap-5 p-5">
        <DialogHeader className="text-left">
          <DialogTitle>{t("start_time.title")}</DialogTitle>
          <DialogDescription>{t("start_time.description")}</DialogDescription>
        </DialogHeader>
        <StartForm shiftId={shiftId} start={start} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export default StartTime;
