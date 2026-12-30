"use client";

import { useId, useRef, useState } from "react";

import { useTranslations } from "next-intl";

import { cn } from "@/utils/helpers/styleMerger";

import { Row } from "./Section";
import type { PreferencesPatch } from "@/server-actions/update-preferences";
import { settingFieldId, usePreferencesDraft } from "@/store/usePreferencesDraft";

/**
 * A number setting that saves when you leave the field (or press Enter).
 * Empty means "no default" when `nullable`. A value that can't be saved
 * stays in the field with the range it has to fit in.
 */
function NumberSetting({
  setting,
  label,
  hint,
  value,
  unit,
  unitPlace = "right",
  nullable,
  min = 0,
  max,
  onSave,
}: {
  setting: keyof PreferencesPatch;
  label: string;
  hint?: string;
  value: number | null | undefined;
  unit: string;
  unitPlace?: "left" | "right";
  nullable?: boolean;
  min?: number;
  /** The server's own limit (PreferencesSchema). */
  max: number;
  onSave: (value: number | null) => void;
}) {
  const id = settingFieldId(setting);
  const messageId = useId();
  const field = useRef<HTMLInputElement>(null);
  const t = useTranslations("settings.money");
  const saved = value === null || value === undefined ? "" : String(value);
  const [draft, setDraft] = useState<string | null>(null);
  const rejected = usePreferencesDraft((state) => state.rejected[setting]);
  const reject = usePreferencesDraft((state) => state.reject);
  // Typing again clears it until the field is left.
  const showError = rejected !== undefined && draft === null;
  const shown = draft ?? rejected ?? saved;

  function commit() {
    // "1-2" reads as empty in a number field: only this tells them apart.
    const unreadable = !!field.current?.validity.badInput;
    if (draft === null && !unreadable) return;
    setDraft(null);
    const trimmed = (draft ?? "").trim();
    const number = Number(trimmed);
    const fits =
      !unreadable &&
      (trimmed === "" ? nullable : Number.isFinite(number) && number >= min && number <= max);
    if (!fits) return reject(setting, trimmed);

    reject(setting, null);
    if (trimmed !== saved) onSave(trimmed === "" ? null : number);
  }

  return (
    <Row
      label={label}
      hint={hint}
      error={showError ? t("out_of_range", { min, max }) : undefined}
      messageId={messageId}
      htmlFor={id}
    >
      <span
        className={cn(
          "flex h-11 w-32 shrink-0 items-center gap-1.5 rounded-xl border bg-surface px-3",
          showError ? "border-destructive" : "border-border-strong focus-within:border-accent"
        )}
      >
        {unitPlace === "left" ? <span className="text-sm text-ink-muted">{unit}</span> : null}
        <input
          ref={field}
          id={id}
          aria-invalid={showError || undefined}
          aria-describedby={messageId}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step="any"
          placeholder={nullable ? t("none") : undefined}
          value={shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="h-full w-full min-w-0 bg-transparent text-right text-[0.9375rem] text-ink tabular-nums outline-hidden placeholder:text-ink-subtle"
        />
        {unitPlace === "right" ? <span className="text-sm text-ink-muted">{unit}</span> : null}
      </span>
    </Row>
  );
}

export default NumberSetting;
