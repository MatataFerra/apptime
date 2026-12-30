"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { LoginInputs } from "@/types";

import Form from "@/components/ui/Form";
import Input from "@/components/ui/Input";
import Loader from "@/components/ui/Loader";

import { authClient } from "@/utils/auth/client";
import { PATH_NAMES } from "@/utils/constants/pathnames";
import { safeRedirectPath } from "@/utils/helpers/safeRedirect";

import { Link } from "@/i18n/navigation";
import { useSignInEmail } from "@/store/useSignInEmail";

/** Something@something.something; whether it exists is the server's to say. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function FormLogin() {
  const searchParams = useSearchParams();
  // Coming from Sign up with an email that already has an account.
  const signUpEmail = useSignInEmail((state) => state.email);

  const {
    handleSubmit,
    register,
    setFocus,
    setError,
    formState: { errors },
  } = useForm<LoginInputs>({ defaultValues: { email: signUpEmail, password: "" } });
  // From the confirmation link, opened where nobody is signed in.
  const justVerified = searchParams.get("email") === "verified" && !searchParams.get("error");
  // From an email-change link: it only works signed in (see utils/auth).
  const signInFirst = searchParams.get("error") === "SIGN_IN_FIRST";
  const [loading, setLoading] = useState(false);
  const t = useTranslations("auth.login");
  const tf = useTranslations("auth.fields");
  const te = useTranslations("errors");
  const tv = useTranslations("validation");

  function onSubmit({ email, password }: LoginInputs) {
    setLoading(true);
    if (email.trim().length === 0) {
      setFocus("email");
      setLoading(false);

      return;
    }
    if (!EMAIL_SHAPE.test(email.trim())) {
      setError("email", { message: tv("invalid_email") }, { shouldFocus: true });
      setLoading(false);

      return;
    }
    if (password.trim().length === 0) {
      setFocus("password");
      setLoading(false);

      return;
    }

    authClient.signIn
      .email({ email, password })
      // No answer at all: the request never got there.
      .catch(() => ({ error: { status: 0 } }))
      .then(({ error }) => {
        if (!error) {
          // Full load, so the server renders with the new session.
          // Only same-site paths are followed.
          window.location.assign(safeRedirectPath(searchParams.get("redirect"), PATH_NAMES.HOME));
          return;
        }
        // 401: they don't match. 400: not an email the server accepts.
        if (error.status === 401 || error.status === 400) {
          return setError("password", { message: t("wrong_password") }, { shouldFocus: true });
        }
        // The rest isn't about what was typed, so the fields stay unmarked.
        const reason =
          error.status === 429
            ? "too_many_attempts"
            : error.status === 0
              ? "no_connection"
              : "generic";
        return setError("root", { message: te(reason) });
      })
      .finally(() => setLoading(false));
  }

  return (
    <>
      <Loader
        loading={loading}
        type="spinner"
        loaderClasses="spinner h-12 w-12"
        loaderContainerClasses="flex h-full justify-center items-center"
      />

      <Form
        classes="grid h-full grid-rows-[1fr_auto]"
        onSubmit={handleSubmit(onSubmit)}
        id="formLogin"
        noValidate
      >
        <section className="flex flex-col gap-6 self-center">
          <header className="flex flex-col gap-1">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
              {t("title")}
            </h1>
            <p className="text-sm text-ink-muted">
              {t(signInFirst ? "email_change" : justVerified ? "email_verified" : "subtitle")}
            </p>
          </header>
          <fieldset className="flex flex-col gap-4">
            <Input
              variant="default"
              type="email"
              label={tf("email")}
              basis="basis-0"
              autoComplete="username"
              isError={!!errors.email || !!errors.password?.message?.trim()}
              description={errors.email?.message}
              {...register("email")}
            />
            <Input
              type="password"
              label={tf("password")}
              basis="basis-0"
              autoComplete="current-password"
              showPassword
              isError={!!errors.password?.message?.trim()}
              description={errors.password?.message}
              {...register("password")}
            />
          </fieldset>
          {errors.root?.message ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {errors.root.message}
            </p>
          ) : null}
          <div className="flex items-center justify-between text-sm">
            <Link
              className="hit-y relative font-medium text-accent underline-offset-4 hover:underline"
              href={PATH_NAMES.REGISTER}
            >
              {t("register_link")}
            </Link>
            <Link
              className="hit-y relative text-ink-muted underline-offset-4 hover:underline"
              href={PATH_NAMES.RESET_PASSWORD}
            >
              {t("forgot_link")}
            </Link>
          </div>
        </section>
      </Form>
    </>
  );
}
