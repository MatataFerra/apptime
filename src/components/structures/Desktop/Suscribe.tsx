"use client";

import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import api from "@/services/Api";

import { Inputs, SuscribeSchema } from "@/types";

import Button from "@/components/ui/Button";
import Loader from "@/components/ui/Loader";

import useZodI18n from "@/hooks/useZodI18n";

/** The API client doesn't throw on a 4xx/5xx: it returns the body, without `response: true`. */
async function joinWaitingList(email: string) {
  const result = await api.createWaitingList(email);
  if (!result?.response) throw new Error("waiting-list");
}

/** Strip at the bottom of the desktop page: get an email when desktop is out. */
function Suscribe() {
  useZodI18n();
  const t = useTranslations("no_mobile");

  const mutation = useMutation({
    mutationFn: joinWaitingList,
    onError: () => {
      setError("email", { message: t("subscription.error") }, { shouldFocus: true });
    },
  });
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<Inputs>({
    resolver: zodResolver(SuscribeSchema),
  });

  function onSubmit(event: Inputs) {
    clearErrors("email");

    mutation.mutate(event.email);
  }

  return (
    <section
      aria-labelledby="waitlist-title"
      className="border-t border-border bg-surface px-6 py-6 sm:px-8"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-x-12 gap-y-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 id="waitlist-title" className="text-base font-semibold text-ink">
            {t("subscription.title")}
          </h2>
          <p className="text-[0.9375rem] text-pretty text-ink-muted">
            {t("subscription.notify_message")}
          </p>
        </div>

        <div className="w-full max-w-md lg:shrink-0">
          {mutation.isSuccess ? null : (
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={handleSubmit(onSubmit)}
              noValidate
            >
              <label htmlFor="waitlist-email" className="sr-only">
                {t("subscription.email_label")}
              </label>
              <input
                id="waitlist-email"
                type="email"
                autoComplete="email"
                placeholder={t("subscription.placeholder")}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "waitlist-error" : undefined}
                className="h-12 w-full min-w-0 rounded-md border border-border-strong bg-surface px-3 text-base text-ink outline-hidden transition-colors placeholder:text-ink-muted focus:border-accent focus:ring-3 focus:ring-accent/15 aria-invalid:border-destructive aria-invalid:focus:ring-destructive/15"
                {...register("email")}
              />
              <Button
                type="submit"
                disabled={isSubmitting || mutation.isPending}
                classes="w-auto shrink-0"
              >
                {mutation.isPending ? (
                  <Loader.spinner
                    bg="text-primary-foreground/30"
                    spinColor="fill-primary-foreground"
                  />
                ) : null}
                {t("subscription.submit")}
              </Button>
            </form>
          )}

          {/* Always mounted, so screen readers announce the message when it arrives. */}
          <p role="status" className="font-semibold text-accent">
            {mutation.isSuccess ? t("subscription.success_message") : null}
          </p>
          {errors.email?.message ? (
            <p
              id="waitlist-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-destructive"
            >
              {errors.email.message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default Suscribe;
