import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";

import { isDisposableEmail } from "@/services/Auth/disposable";
import PasswordService from "@/services/Auth/password";
import { EMAIL_VERIFY_LINK_TTL_S } from "@/services/Auth/verification";
import { sendEmail } from "@/services/Email";
import { greetingName } from "@/services/Email/greeting";
import { sendSecurityNotice } from "@/services/Email/security";
import { clientIp, consumeRateLimit } from "@/services/RateLimit";

import type { Locale } from "@/types";

import { EmailTemplate, VerifyEmailTemplate } from "@/components/ui/EmailTemplate";

import { MAX_USER_NAME } from "@/utils/constants";
import { isLocale } from "@/utils/helpers/locale";

import { translatorFor } from "@/i18n/translator";
import prisma from "#/prisma/client";

/** Locale of the page that asked (reset, email change), from the redirect it passed. */
function localeFromCallback(url: string): Locale {
  try {
    const callback = new URL(url).searchParams.get("callbackURL") ?? "";
    const locale = callback.split("/").filter(Boolean)[0];
    return isLocale(locale) ? locale : "en";
  } catch {
    return "en";
  }
}

/**
 * The account an email-change link is for, or null for any other token. Read
 * without checking the signature: Better Auth does that right after, on the
 * same token, so a made-up one gets nowhere.
 */
function emailChangeAccount(token: unknown) {
  if (typeof token !== "string") return null;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    return payload.updateTo ? { userId: payload.userId as unknown } : null;
  } catch {
    return null;
  }
}

/** Endpoints that set a password, and the body field it comes in. */
const PASSWORD_FIELD_BY_PATH: Record<string, string> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
  "/set-password": "newPassword",
};

/** Where each endpoint takes the email of the account being created or changed. */
const EMAIL_FIELD_BY_PATH: Record<string, string> = {
  "/sign-up/email": "email",
  "/change-email": "newEmail",
};

/** Endpoints that take the account's name. */
const NAME_PATHS = new Set(["/sign-up/email", "/update-user"]);

/**
 * Endpoints that email any address the caller types, per IP and hour.
 * Better Auth's own limit (3 every 10 s) still allows a thousand an hour.
 * Room for a hostel or a packhouse signing up on the same wifi.
 */
const EMAILING_PER_IP: Record<string, { window: number; max: number }> = {
  "/sign-up/email": { window: 60 * 60, max: 20 },
  "/change-email": { window: 60 * 60, max: 10 },
};

const baseURL = process.env.BETTER_AUTH_URL ?? process.env.NEXTAUTH_URL;

/**
 * Better Auth (replaces next-auth). Email + password (scrypt) and Google,
 * database sessions in the Session table, cached in a signed cookie for
 * 5 minutes so most requests don't hit Turso.
 */
/**
 * Reset and verification emails per recipient, checked where they're sent:
 * the server action has its own limits, but /api/auth/request-password-reset,
 * /send-verification-email and /change-email reach these callbacks directly
 * and Better Auth only limits them per IP (3 a minute). Over the budget the
 * email is skipped quietly; the response stays the same, so nothing tells
 * whether the address has an account.
 */
const EMAILS_PER_RECIPIENT = { window: 60 * 60, max: 3 };

async function withinRecipientBudget(kind: "reset" | "verify" | "email-change-notice", to: string) {
  const ok = await consumeRateLimit(
    `${kind}-email:sent:${to.trim().toLowerCase()}`,
    EMAILS_PER_RECIPIENT
  );
  // eslint-disable-next-line no-console -- server log when an email is skipped
  if (!ok) console.warn(`[auth] ${kind} email skipped: recipient limit reached`);
  return ok;
}

export const auth = betterAuth({
  appName: "CasualApp",
  baseURL,
  // Vercel previews live on their own host; let them sign in too.
  trustedOrigins: process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : [],
  // The old env names keep working until they're renamed.
  secret: process.env.BETTER_AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "sqlite" }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    // "Your password was changed", to the account's own address.
    async onPasswordReset({ user }, request) {
      await sendSecurityNotice({
        to: user.email,
        name: greetingName(user),
        kind: "password_changed",
        headers: request?.headers,
      });
    },
    async sendResetPassword({ user, url, token }) {
      if (!(await withinRecipientBudget("reset", user.email))) return;
      const locale = localeFromCallback(url);
      await sendEmail({
        local: "resetpassword",
        to: user.email,
        subject:
          process.env.RESEND_SUBJECT ?? translatorFor(locale)("email.reset_password.subject"),
        // Links to our own page (/{locale}/reset/{token}), which calls resetPassword.
        email: EmailTemplate({
          firstName: greetingName(user),
          url: `${(baseURL ?? "").replace(/\/$/, "")}/`,
          locale,
          endpoint: "reset",
          token,
        }),
      });
    },
  },

  // Sent on sign up (confirm within EMAIL_VERIFY_GRACE_MS or the account is
  // restricted to the "confirm your email" page) and to confirm a new email
  // from Settings. The link goes to /api/auth/verify-email, which marks the
  // address verified (or applies the change) and redirects back.
  emailVerification: {
    sendOnSignUp: true,
    // Opening the link doesn't sign anyone in. Someone could sign up with an
    // address that isn't theirs; if its owner confirmed it, they'd land in an
    // account whose password somebody else knows. Without a session they go
    // to Log in, and the way in is resetting the password, which also signs
    // the other person out. A browser already signed in stays signed in, and
    // usableSession() reads the confirmation from the database.
    autoSignInAfterVerification: false,
    expiresIn: EMAIL_VERIFY_LINK_TTL_S,
    async sendVerificationEmail({ user, url }, request) {
      // user.email is the address being confirmed (the new one on a change).
      if (!(await withinRecipientBudget("verify", user.email))) return;
      const locale = localeFromCallback(url);
      // Never the account's name: on sign up and on a change alike, whoever
      // typed this address may not own it.
      const firstName = greetingName({ email: user.email });
      const kind = request?.url?.includes("/change-email") ? "change" : "signup";
      try {
        await sendEmail({
          local: "account",
          to: user.email,
          subject: translatorFor(locale)(`email.verify_email.${kind}.subject`),
          email: VerifyEmailTemplate({ firstName, url, locale, kind }),
        });
      } catch (error) {
        // A failed email mustn't fail the sign up: the user can resend it
        // from the "confirm your email" page.
        // eslint-disable-next-line no-console -- server log for failed emails
        console.error("[auth] verification email not sent", error);
      }
    },
  },

  // Same password rules as the register and reset forms, enforced here too:
  // the forms are only the client, and /api/auth/* can be called directly.
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // An email change is finished by whoever asked for it, still signed in.
      // Better Auth takes the link without a session for 24 hours, so someone
      // signed out by a password reset could still move the account to their
      // own address and reset the password again. Read from the database: the
      // cookie cache outlives a revoked session by 2 minutes.
      if (ctx.path === "/verify-email") {
        const change = emailChangeAccount(ctx.query?.token);
        if (change) {
          const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
          if (!session || session.user.id !== change.userId) {
            // Our own page, never the link's callbackURL: it isn't checked yet.
            const locale = localeFromCallback(ctx.request?.url ?? "");
            throw ctx.redirect(`/${locale}/settings?email=updated&error=SIGN_IN_FIRST`);
          }
        }
      }

      // No temporary inboxes (10minutemail, mailinator…, plus the CMS's
      // block rules): the account has to be reachable to confirm it and to
      // recover it.
      const emailField = EMAIL_FIELD_BY_PATH[ctx.path];
      const email = emailField
        ? (ctx.body as Record<string, unknown> | undefined)?.[emailField]
        : null;
      if (typeof email === "string" && (await isDisposableEmail(email))) {
        throw new APIError("BAD_REQUEST", {
          message: "Disposable email addresses aren't allowed",
          code: "DISPOSABLE_EMAIL",
        });
      }

      const field = PASSWORD_FIELD_BY_PATH[ctx.path];
      const password = field ? (ctx.body as Record<string, unknown> | undefined)?.[field] : null;
      if (typeof password === "string" && !new PasswordService(password).validPassword().valid) {
        throw new APIError("BAD_REQUEST", { message: "Password is not valid" });
      }

      const name = NAME_PATHS.has(ctx.path)
        ? (ctx.body as { name?: unknown } | undefined)?.name
        : null;
      if (typeof name === "string" && name.length > MAX_USER_NAME) {
        throw new APIError("BAD_REQUEST", { message: "Name is too long", code: "NAME_TOO_LONG" });
      }

      // Last, so a refused form doesn't use up a try. No IP: a call from the
      // server itself, or a request that didn't come through the platform.
      const perIp = EMAILING_PER_IP[ctx.path];
      if (perIp && ctx.headers?.get("x-forwarded-for")) {
        const key = `auth${ctx.path}:ip:${clientIp(ctx.headers)}`;
        if (!(await consumeRateLimit(key, perIp))) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: "Too many requests",
            code: "TOO_MANY_REQUESTS",
          });
        }
      }
    }),
    // Heads-ups to the account's own address once a change went through.
    after: createAuthMiddleware(async (ctx) => {
      const returned = ctx.context.returned;
      if (!returned || isAPIError(returned)) return;

      if (ctx.path === "/change-password") {
        const user = (
          returned as { user?: { email: string; name: string; emailVerified?: boolean } }
        ).user;
        if (user) {
          await sendSecurityNotice({
            to: user.email,
            name: greetingName(user),
            kind: "password_changed",
            headers: ctx.headers,
          });
        }
      }

      if (ctx.path === "/change-email") {
        // To the current address: if someone else asked, this is how you find out.
        const session = await getSessionFromCtx(ctx).catch(() => null);
        const newEmail = (ctx.body as { newEmail?: string } | undefined)?.newEmail;
        if (
          session &&
          newEmail &&
          (await withinRecipientBudget("email-change-notice", session.user.email))
        ) {
          await sendSecurityNotice({
            to: session.user.email,
            name: greetingName(session.user),
            kind: "email_change",
            headers: ctx.headers,
            newEmail: newEmail.toLowerCase(),
          });
        }
      }
    }),
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    },
  },

  account: {
    // Google is linked from Settings, signed in. A Google sign-in doesn't
    // join an existing account by email on its own: that account may have a
    // password set by someone else (see autoSignInAfterVerification).
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      disableImplicitLinking: true,
    },
  },

  user: {
    // The new address must be confirmed from its inbox before it replaces
    // the current one (Settings → Account and security).
    changeEmail: { enabled: true },
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "USER", input: false },
      type_account: {
        type: "string",
        required: false,
        defaultValue: "CREDENTIALS",
        input: false,
      },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days, as before
    updateAge: 60 * 60 * 24,
    // How long a revoked session (password reset, deleted account, admin
    // role removed) can keep working on another device. Shorter means more
    // database reads; 2 minutes keeps most navigation off Turso.
    cookieCache: { enabled: true, maxAge: 2 * 60 },
  },

  databaseHooks: {
    // A deactivated account (User.isActive false, set by an admin) can't get
    // a session by any route: email, Google, the sign-in after sign up.
    session: {
      create: {
        async before(session) {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { isActive: true },
          });
          if (user && !user.isActive) {
            throw new APIError("FORBIDDEN", {
              message: "This account is disabled",
              code: "ACCOUNT_DISABLED",
            });
          }
        },
      },
    },
    user: {
      create: {
        // Every user needs their Shift container (shifts hang from it) and
        // a Config row, as the old register flow created.
        async after(user) {
          await prisma.shift.upsert({
            where: { userId: user.id },
            create: { userId: user.id },
            update: {},
          });
          await prisma.config.upsert({
            where: { userId: user.id },
            create: { userId: user.id, weekStartsOn: "monday" },
            update: {},
          });
        },
      },
    },
  },

  // In the database, not in memory: on Vercel each instance had its own
  // counts, so the limit barely held. Defaults: 100 per 10 s, sign-in and
  // sign-up 3 per 10 s, password reset 3 per minute, per IP.
  rateLimit: { storage: "database" },

  // Sets cookies from server actions (sign in/out called on the server).
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
