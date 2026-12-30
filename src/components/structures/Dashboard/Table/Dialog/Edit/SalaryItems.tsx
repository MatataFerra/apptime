"use client";

import { useState } from "react";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import Toast from "@/services/Toast";

import type { HourlyType, ProductionType } from "@/types";

import {
  useContributionEdits,
  useTaxEdits,
} from "@/components/structures/Dashboard/Table/Dialog/store/salaryItemEdits";
import TaxPicker from "@/components/structures/SalaryItems/TaxPicker";
import Button from "@/components/ui/Button";

import { cn } from "@/utils/helpers/styleMerger";

import { sameSalaryItem } from "@/store/useTaxOrContributionStore";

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

/**
 * The picker from the shift forms over this shift's items: tapping one it
 * already has takes it off, any other goes on, all once the edit is saved.
 */
function ItemPicker({ items, kind, onDone }: { items: Item[]; kind: Kind; onDone: () => void }) {
  const { remove, rateChanges, add, markToRemove, restore, addNew, dropNew } = EDITS[kind]();
  const t = useTranslations("dashboard.taxes");
  const kept = items
    .filter((item) => !remove.includes(item.id))
    .map((item) => ({
      id: item.id,
      name: item.name,
      value: rateChanges.find((c) => c.id === item.id)?.value ?? Number(item.value),
      description: item.description,
    }));

  return (
    <div
      className="flex w-full flex-col gap-3 rounded-xl border border-border p-3.5"
      // Enter in "New tax" would save the whole edit.
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <TaxPicker
        bare
        kind={kind === "tax" ? "taxes" : "contributions"}
        store={{
          salaryElement: [...kept, ...add],
          add: (picked) => {
            const removed = items.find((i) => remove.includes(i.id) && sameSalaryItem(i, picked));
            if (removed) restore(removed.id);
            else addNew(picked);
          },
          remove: (picked) => {
            const own = kept.find((item) => sameSalaryItem(item, picked));
            if (own) markToRemove(own.id);
            else dropNew(picked);
          },
        }}
      />
      <Button type="button" variant="secondary" size="md" classes="w-full" onClick={onDone}>
        {t("done")}
      </Button>
    </div>
  );
}

/** The shift's taxes or contributions: add one, change a rate or take one off. */
function SalaryItems({ shift, kind }: Props) {
  const useEdits = EDITS[kind];
  const { remove, rateChanges, add, markToRemove, restore, clearRate, dropNew } = useEdits();
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const t = useTranslations("dashboard.taxes");
  const ts = useTranslations("shift");
  const tTax = useTranslations("tax_picker");
  const tContribution = useTranslations("contribution_picker");
  const isTax = kind === "tax";
  const items: Item[] = (isTax ? shift.taxes : shift.contributions) ?? [];

  if (picking) return <ItemPicker items={items} kind={kind} onDone={() => setPicking(false)} />;

  return (
    <div className="flex w-full flex-col gap-2">
      <h3 className="text-sm font-medium text-ink">
        {isTax ? ts("review.taxes") : ts("fields.contributions")}
      </h3>
      <ul className="flex flex-col gap-2 empty:hidden">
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
        {add.map((item) => (
          <li
            key={`${item.name}-${item.value}`}
            className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent-soft px-3.5 py-2"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">
                {item.name} <span className="tabular-nums">{item.value}%</span>
              </span>
              <span className="text-xs text-ink-muted">{t("will_add")}</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              classes="w-auto"
              onClick={() => dropNew(item)}
            >
              {t("undo")}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="md"
        classes="w-full border-dashed"
        onClick={() => setPicking(true)}
      >
        <Plus className="size-4" aria-hidden="true" />
        {(isTax ? tTax : tContribution)("add")}
      </Button>
    </div>
  );
}

export default SalaryItems;
