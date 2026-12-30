import { forwardRef, type Ref, useId, useState } from "react";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { InputProps } from "@/types/forms";

import { INPUT_VARIANTS } from "@/utils/constants/tailwind";
import { cn } from "@/utils/helpers/styleMerger";

/**
 *
 * @param variant
 * @param type
 * @param isError
 * @param isRequired
 * @param classes
 * @param name
 * @param description
 * @param measure
 * @param measurePlace
 * @param showPassword
 * @param ref
 * @returns
 */

/** The eye in a password field: shows what was typed, or hides it again. */
function RevealButton({
  fieldId,
  revealed,
  onToggle,
}: {
  fieldId?: string;
  revealed: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("auth.fields");
  const Icon = revealed ? EyeOff : Eye;

  return (
    <button
      type="button"
      aria-label={t("show_password")}
      aria-pressed={revealed}
      aria-controls={fieldId}
      onClick={onToggle}
      className="relative order-3 hit-area shrink-0 rounded-md text-ink-muted hover:text-ink"
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

const input = forwardRef(function Input(
  {
    variant = "default",
    type,
    isError,
    isRequired,
    classes,
    description,
    measure,
    measurePlace,
    label,
    labelClasses,
    containerClasses,
    showPassword = false,
    ...props
  }: InputProps,
  ref: Ref<HTMLInputElement>
) {
  const descriptionId = useId();
  const [revealed, setRevealed] = useState(false);

  if (label && !props.name && process.env.NODE_ENV === "development") {
    // eslint-disable-next-line no-console
    console.log(
      "\x1b[31m%s\x1b[0m",
      "Input component with label: " + "'" + label + "'" + " must have a name prop"
    );
  }

  return (
    <div className={cn(containerClasses, "w-full")}>
      {label && (
        <label
          htmlFor={props.name}
          className={cn("mb-1.5 block text-sm font-medium text-ink", labelClasses)}
        >
          {label}
        </label>
      )}

      <div
        className={cn(
          "group flex w-full items-center justify-between rounded-md bg-transparent px-3 py-2",
          type === "radio" || type === "checkbox"
            ? INPUT_VARIANTS["radio"]
            : INPUT_VARIANTS[variant],
          variant === "underline" && "border-none",
          isError && "border-destructive focus-within:border-destructive focus-within:ring-destructive/15",
          "h-fit min-h-12",
          "gap-2",
          classes
        )}
      >
        <input
          id={props.name}
          ref={ref}
          type={showPassword && revealed ? "text" : type}
          {...(showPassword ? { autoCapitalize: "none", spellCheck: false } : {})}
          autoComplete="off"
          aria-invalid={isError || undefined}
          aria-describedby={description ? descriptionId : undefined}
          className={cn(
            variant === "underline"
              ? "border-b-2 border-b-border transition-colors hover:border-b-border-strong focus:border-b-accent"
              : cn("border-none", type !== "radio" && type !== "checkbox" && "-my-2 min-h-11"),
            "h-full w-full bg-transparent text-ink outline-hidden placeholder:text-ink-subtle",
            measurePlace === "left" ? "order-2" : "order-1"
          )}
          {...props}
        />
        {measure && (
          <span
            className={cn(
              "text-sm text-ink-muted",
              measurePlace === "left" ? "order-1" : "order-2"
            )}
          >
            {measure}
          </span>
        )}
        {showPassword ? (
          <RevealButton
            fieldId={props.name}
            revealed={revealed}
            onToggle={() => setRevealed((shown) => !shown)}
          />
        ) : null}
      </div>
      {description && (
        <small
          id={descriptionId}
          className={cn(
            "mt-1 block text-xs",
            isError ? "text-destructive" : "text-ink-muted"
          )}
        >
          {description}
        </small>
      )}
    </div>
  );
});

export default input;
