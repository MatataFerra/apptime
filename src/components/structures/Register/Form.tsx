"use client";

import { useForm, useWatch } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";

import Toast from "@/services/Toast";

import List from "@/components/structures/share/PasswordReqList";
import Form from "@/components/ui/Form";
import Input from "@/components/ui/Input";
import Loader from "@/components/ui/Loader";
import Stack from "@/components/ui/Stack";

import { usePasswordValid } from "@/providers/PasswordValidProvider";

import { authClient } from "@/utils/auth/client";
import { MAX_ATTEMPTS_TO_REGISTER } from "@/utils/constants";
import { PATH_NAMES } from "@/utils/constants/pathnames";
import usePasswordErrors from "@/hooks/usePasswordErrors";
import useZodI18n from "@/hooks/useZodI18n";

import { getPathname, Link } from "@/i18n/navigation";
import { useSignInEmail } from "@/store/useSignInEmail";

/** The kind of form error that comes with the way to Log in. */
const ALREADY_EXISTS = "already_exists";

const RegisterSchema = z.object({
  email: z.string().min(1).email(),
  password: z.string().min(8),
});

type RegisterInputs = {
  email: string;
  password: string;
};

function RegisterForm() {
  useZodI18n();
  const t = useTranslations("auth.register");
  const tf = useTranslations("auth.fields");
  const locale = useLocale();

  const te = useTranslations("errors");
  const {
    handleSubmit,
    register,
    setError,
    control,
    formState: { errors },
  } = useForm<RegisterInputs>({
    resolver: zodResolver(RegisterSchema),
  });

  const passwordWatched = useWatch({ control, name: "password" }) ?? "";
  const emailWatched = useWatch({ control, name: "email" }) ?? "";

  const { updateButtonBloqued, addAttempToRegister, attempsToRegister } = usePasswordValid();
  const { passedErrors } = usePasswordErrors(passwordWatched);

  const { mutate, isPending } = useMutation({
    // Offline it fails and says so, instead of waiting for a connection.
    networkMode: "always",
    // Better Auth creates the user, the password account and the session
    // (autoSignIn), so there's no separate sign-in step anymore.
    mutationFn: ({ email, password }: RegisterInputs) =>
      authClient.signUp.email({
        email,
        password,
        name: email.split("@")[0],
        // Where the confirmation email's link lands (and its language):
        // Settings says the email is confirmed.
        callbackURL: `/${locale}/settings?email=verified`,
      }),

    onMutate() {
      //Blocking the register button
      updateButtonBloqued();

      //User is attempt to register wrongly
      addAttempToRegister();
    },

    onSuccess({ error }, { email }) {
      if (error) {
        if (error.code?.startsWith("USER_ALREADY_EXISTS")) {
          // Log in starts with this email, so it isn't typed twice.
          useSignInEmail.setState({ email });
          return setError("root", { type: ALREADY_EXISTS, message: t("user_already_exist") });
        }

        if (error.code === "DISPOSABLE_EMAIL") {
          return setError("email", { message: t("disposable_email") }, { shouldFocus: true });
        }

        // Not about what was typed: it stays above the button until the next try.
        return setError("root", {
          message: error.status === 429 ? te("too_many_attempts") : t("invalid_body"),
        });
      }

      Toast({
        message: t("successful"),
        type: "success",
        duration: 2000,
        itemID: "success_register",
      });

      // Full load, so the server renders with the new session.
      window.location.assign(getPathname({ href: PATH_NAMES.HOME, locale }));
    },

    // No answer at all: the request never got there.
    onError() {
      setError("root", { message: te("no_connection") });
    },

    onSettled() {
      // Deblock the register button
      updateButtonBloqued();
    },
  });

  async function onSubmit(data: RegisterInputs) {
    if (attempsToRegister === MAX_ATTEMPTS_TO_REGISTER) {
      // Block the button
      updateButtonBloqued();
      return Toast({
        message: t("max_attempts"),
        type: "error",
        duration: 2000,
      });
    }

    mutate({
      email: data.email,
      password: data.password,
    });
  }

  return (
    <>
      <Loader
        loading={isPending}
        type="spinner"
        loaderClasses="spinner h-12 w-12"
        loaderContainerClasses="flex h-full justify-center items-center"
      />
      <Form
        classes="mb-4 flex flex-col justify-center gap-4"
        id="registerForm"
        // The app's own messages, in its language, instead of the browser's.
        noValidate
        onSubmit={handleSubmit(onSubmit)}
      >
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
            {t("title")}
          </h1>
          <p className="text-sm text-ink-muted">{t("subtitle")}</p>
        </header>
        <Stack spacing={4} orientation="vertical">
          <Input
            basis="basis-0"
            type="email"
            label={tf("email")}
            autoComplete="username"
            isError={!!errors.email}
            description={errors.email?.message}
            {...register("email")}
          />
          <Input
            basis="basis-0"
            type="password"
            label={tf("password")}
            autoComplete="new-password"
            showPassword
            isError={!!errors.password}
            description={errors.password?.message}
            {...register("password")}
          />
        </Stack>
        <List errors={passedErrors} password={passwordWatched} />
        {errors.root?.message ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {errors.root.message}
            {errors.root.type === ALREADY_EXISTS ? (
              <>
                {" "}
                <Link
                  href={PATH_NAMES.LOGIN}
                  className="hit-y relative text-accent underline underline-offset-4"
                >
                  {t("login_link")}
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </Form>
    </>
  );
}

export default RegisterForm;
