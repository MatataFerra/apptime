"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import Toast from "@/services/Toast";

import type { HourlyType, ProductionType } from "@/types";

import {
  useContributionEdits,
  useTaxEdits,
} from "@/components/structures/Dashboard/Table/Dialog/store/salaryItemEdits";
import Button from "@/components/ui/Button";

import { cn } from "@/utils/helpers/styleMerger";

type Kind = "tax" | "contribution";

type Props = {
  shift: HourlyType | ProductionType;
  kind: Kind;
};

/** Taxes and contributions have the same shape. */
type Item = NonNullable<HourlyType["taxes"]>[number];

const EDITS = { tax: useTaxEdits, contribution: useContributionEdits };

/** Rate input for one item; the change only applies to this shift. */
function RateEditor({ item, kind, onDone }: { item: Item; kind: Kind; onDone: () => void }) {
  const useEdits = EDITS[kind];
  const { rateChanges, setRate, clearRate } = useEdits();
  const pending = rateChanges.find((c) => c.id === item.id);
  const [draft, setDraft] = useState(String(pending?.value ?? item.value));
  const t = useTranslations("dashboard.taxes");

  function commit() {
    const value = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(value) || value < 0 || value > 100) {
      Toast({ type: "error", message: t("rate_range"), duration: 1500 });
      return;
    }
    if (value === Number(item.value)) clearRate(item.id);
    else setRate({ id: item.id, value });
    onDone();
  }

  return (
    <span className="flex items-center gap-2">
      <span className="flex h-10 w-24 items-center gap-1 rounded-xl border border-border-strong bg-surface px-2.5 focus-within:border-accent">
        <input
          autoFocus
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step="any"
          aria-label={t("new_rate", { name: item.name })}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") onDone();
          }}
          className="w-full min-w-0 bg-transparent text-right text-sm text-ink tabular-nums outline-hidden"
        />
        <span className="text-xs text-ink-muted">%</span>
      </span>
      <Button type="button" variant="ghost" size="sm" classes="w-auto" onClick={commit}>
        {t("ok")}
      </Button>
    </span>
  );
}

/** The shift's taxes or contributions, to change a rate or take one off. Nothing without any. */
function SalaryItems({ shift, kind }: Props) {
  const useEdits = EDITS[kind];
  const { remove, rateChanges, markToRemove, restore, clearRate } = useEdits();
  const [editing, setEditing] = useState<number | null>(null);
  const t = useTranslations("dashboard.taxes");
  const ts = useTranslations("shift");
  const isTax = kind === "tax";
  const items: Item[] = (isTax ? shift.taxes : shift.contributions) ?? [];

  if (items.length === 0) return null;

  return (
    <div className="flex w-full flex-col gap-2">
      <h3 className="text-sm font-medium text-ink">
        {isTax ? ts("review.taxes") : ts("fields.contributions")}
      </h3>
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const removing = remove.includes(item.id);
          const newRate = rateChanges.find((c) => c.id === item.id)?.value;
          const changed = newRate !== undefined;

          return (
            <li
              key={item.id}
              className={cn(
                "flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3.5 py-2 transition-colors",
                removing
                  ? "border-destructive/40 bg-destructive-soft"
                  : changed
                    ? "border-accent/40 bg-accent-soft"
                    : "border-border bg-surface"
              )}
            >
              <span className={cn("flex min-w-0 flex-col", removing && "text-destructive")}>
                <span className={cn("text-sm font-medium", removing && "line-through")}>
                  {item.name}{" "}
                  {changed ? (
                    <span className="whitespace-nowrap">
                      <span className="text-ink-muted tabular-nums line-through">
                        {item.value}%
                      </span>{" "}
                      <span className="tabular-nums">{newRate}%</span>
                    </span>
                  ) : (
                    <span className="tabular-nums">{item.value}%</span>
                  )}
                </span>
                {changed ? (
                  <span className="text-xs text-ink-muted">{t("only_this_shift")}</span>
                ) : item.description ? (
                  <span className="truncate text-xs text-ink-muted">{item.description}</span>
                ) : null}
              </span>

              {removing ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  classes="w-auto"
                  onClick={() => {
                    restore(item.id);
                    Toast({
                      type: "plain",
                      message: t(isTax ? "kept" : "kept_contribution"),
                      duration: 1500,
                    });
                  }}
                >
                  {t("undo")}
                </Button>
              ) : editing === item.id ? (
                <RateEditor item={item} kind={kind} onDone={() => setEditing(null)} />
              ) : (
                <span className="flex shrink-0 items-center">
                  {changed ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      classes="w-auto"
                      onClick={() => clearRate(item.id)}
                    >
                      {t("undo")}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      classes="w-auto"
                      onClick={() => setEditing(item.id)}
                    >
                      {t("change_rate")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    classes="w-auto text-destructive"
                    onClick={() => {
                      markToRemove(item.id);
                      Toast({
                        type: "plain",
                        message: t(isTax ? "will_remove" : "will_remove_contribution"),
                        description: t("save_to_apply"),
                        duration: 1500,
                      });
                    }}
                  >
                    {t("remove")}
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default SalaryItems;
