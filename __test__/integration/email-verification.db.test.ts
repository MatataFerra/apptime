// @vitest-environment node
/**
 * Email confirmation on a real SQLite database with the real Better Auth
 * instance: the email sent on sign up, the 5-minute grace period, what an
 * account past it can still do, and no temporary inboxes.
 */
import { createClient } from "@libsql/client";
import { readdirSync, readFileSync } from "fs";
import { NextRequest } from "next/server";
import { join } from "path";
import { beforeAll, describe, expect, test, vi } from "vitest";

const env = vi.hoisted(() => {
  const { mkdtempSync } = require("fs");
  const { tmpdir } = require("os");
  const { join } = require("path");

  const url = `file:${join(mkdtempSync(join(tmpdir(), "apptime-ev-")), "test.db")}`;
  process.env.TURSO_ON = "true";
  process.env.TURSO_DATABASE_URL = url;
  process.env.TURSO_AUTH_TOKEN = "";
  process.env.BETTER_AUTH_SECRET = "test-secret-that-is-long-enough-1234567890";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  return {
    url,
    sent: [] as { to: string; subject: string; url: string; html: string }[],
  };
});

vi.mock("server-only", () => ({}));
// Captures the email instead of sending it; the link is the button's href.
vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async ({ to, subject, html }: Record<string, string>) => {
        const url = /<a href="(http[^"]+)"[^>]*target="_blank"/.exec(html)?.[1] ?? "";
        env.sent.push({ to, subject, url: url.replaceAll("&amp;", "&"), html });
        return { error: null };
      },
    };
  },
}));

import { auth } from "@/utils/auth";
import { getRequestSession } from "@/utils/auth/session";

import { GET as getHourly } from "@/app/api/shift/hourly/route";
import { GET as getUser } from "@/app/api/user/route";
import prisma from "#/prisma/client";

const PASSWORD = "Secreto123!";

async function migrate() {
  const client = createClient({ url: env.url });
  const dir = join(process.cwd(), "prisma/migrations");
  for (const name of readdirSync(dir).sort()) {
    if (!/^\d/.test(name)) continue;
    await client.executeMultiple(readFileSync(join(dir, name, "migration.sql"), "utf8"));
  }
  client.close();
}

function post(path: string, body: unknown, cookie = "") {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", cookie },
      body: JSON.stringify(body),
    })
  );
}

/** The Cookie header a browser would send after these Set-Cookie headers. */
function cookieFrom(headers: Headers) {
  return (headers.get("set-cookie") ?? "")
    .split(/,(?=\s*[\w.-]+=)/)
    .map((c) => c.trim().split(";")[0])
    .join("; ");
}

async function signIn(email: string) {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: PASSWORD },
    returnHeaders: true,
  });
  return cookieFrom(headers);
}

async function signUp(email: string) {
  return post("/sign-up/email", { email, password: PASSWORD, name: email.split("@")[0] });
}

/** Moves the account's creation back, as if `minutes` had passed. */
async function ageAccount(email: string, minutes: number) {
  await prisma.user.update({
    where: { email },
    data: { createdAt: new Date(Date.now() - minutes * 60 * 1000) },
  });
}

function hourlyAs(cookie: string) {
  return getHourly(
    new NextRequest("http://localhost:3000/api/shift/hourly", { headers: { cookie } })
  );
}

describe("email confirmation on a real database", () => {
  beforeAll(migrate);

  test("signing up sends the confirmation email to the new address", async () => {
    env.sent.length = 0;
    expect((await signUp("ana@x.com")).status).toBe(200);
    const mail = env.sent.find((m) => m.to === "ana@x.com");
    expect(mail?.subject).toBe("Confirm your CasualApp email");
    expect(mail?.url).toContain("/api/auth/verify-email?token=");
    // The link outlives the 5-minute grace: it works for 24 hours.
    const token = new URL(mail!.url).searchParams.get("token")!;
    const { iat, exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    expect(exp - iat).toBe(24 * 60 * 60);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { email: "ana@x.com" } })).emailVerified
    ).toBe(false);
  });

  test("within 5 minutes the app works as usual", async () => {
    await signUp("bob@x.com");
    await ageAccount("bob@x.com", 3);
    const cookie = await signIn("bob@x.com");
    expect((await hourlyAs(cookie)).status).toBe(200);
  });

  test("past 5 minutes without confirming: signed in, but the app treats it as signed out", async () => {
    await signUp("cam@x.com");
    await ageAccount("cam@x.com", 10);
    // Signing in still works: the account needs a session to reach the confirm page.
    const cookie = await signIn("cam@x.com");
    expect(cookie).toContain("session_token");

    expect((await hourlyAs(cookie)).status).toBe(401);
    expect(await getRequestSession(new Request("http://x", { headers: { cookie } }))).toBeNull();
    // Better Auth itself still sees the session (resend, sign out).
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).not.toBeNull();
  });

  test("opening the link lifts it for the browsers already signed in", async () => {
    env.sent.length = 0;
    await signUp("dan@x.com");
    const link = env.sent.find((m) => m.to === "dan@x.com")!.url;
    await ageAccount("dan@x.com", 10);
    const oldCookie = await signIn("dan@x.com");
    expect((await hourlyAs(oldCookie)).status).toBe(401);

    const verify = await auth.handler(new Request(link, { headers: { cookie: oldCookie } }));
    expect([200, 302]).toContain(verify.status);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { email: "dan@x.com" } })).emailVerified
    ).toBe(true);

    // The cookie still has the unconfirmed user cached; the database decides.
    expect((await hourlyAs(oldCookie)).status).toBe(200);
  });

  test("the link from the register form lands on Settings and confirms, without signing in", async () => {
    env.sent.length = 0;
    await post("/sign-up/email", {
      email: "gus@x.com",
      password: PASSWORD,
      name: "gus",
      callbackURL: "/es/settings?email=verified",
    });
    const mail = env.sent.find((m) => m.to === "gus@x.com")!;
    // Built from the callback: in Spanish.
    expect(mail.subject).toBe("Confirma tu email de CasualApp");

    // Opened on another device, with no session there.
    const verify = await auth.handler(new Request(mail.url));
    expect(verify.status).toBe(302);
    expect(verify.headers.get("location")).toBe("/es/settings?email=verified");

    // That device isn't signed in: the proxy sends it to Log in.
    expect(verify.headers.get("set-cookie") ?? "").not.toContain("session_token");

    const cookie = await signIn("gus@x.com");
    const response = await getUser(
      new NextRequest("http://localhost:3000/api/user", { headers: { cookie } })
    );
    expect(response.status).toBe(200);
    expect((await response.json()).user).toMatchObject({
      email: "gus@x.com",
      emailVerified: true,
    });
  });

  test("an address signed up by someone else: its owner isn't let into that account", async () => {
    env.sent.length = 0;
    await post("/sign-up/email", {
      email: "victim@x.com",
      password: PASSWORD,
      name: "Your account is locked https://evil.example",
    });
    const attacker = await signIn("victim@x.com");
    const mail = env.sent.find((m) => m.to === "victim@x.com")!;
    // What the attacker typed isn't in the email.
    expect(mail.html).not.toContain("evil");
    expect(mail.html).toContain("Hi, victim");

    // The owner confirms it by mistake: no session in their browser.
    const verify = await auth.handler(new Request(mail.url));
    expect(verify.headers.get("set-cookie") ?? "").not.toContain("session_token");

    // Their way in is a new password, and it signs the attacker out.
    env.sent.length = 0;
    await post("/request-password-reset", { email: "victim@x.com", redirectTo: "/en/reset" });
    const token = env.sent[0].url.split("/").at(-1)!;
    const reset = await post("/reset-password", { token, newPassword: "Otro-Secreto9" });
    expect(reset.status).toBe(200);
    expect(
      await auth.api.getSession({
        headers: new Headers({ cookie: attacker }),
        query: { disableCookieCache: true },
      })
    ).toBeNull();
    await expect(signIn("victim@x.com")).rejects.toThrow();
  });

  test("an email change asked for before the password was reset can't be finished after it", async () => {
    await post("/sign-up/email", { email: "owner@x.com", password: PASSWORD, name: "o" });
    const confirm = env.sent.find((m) => m.to === "owner@x.com")!.url;
    const attacker = await signIn("owner@x.com");
    const callbackURL = "/es/settings?email=updated";
    await post("/change-email", { newEmail: "attacker@y.com", callbackURL }, attacker);
    const change = env.sent.find((m) => m.to === "attacker@y.com")!.url;

    // The owner confirms, resets the password, and is back in charge.
    await auth.handler(new Request(confirm));
    env.sent.length = 0;
    await post("/request-password-reset", { email: "owner@x.com", redirectTo: "/en/reset" });
    const token = env.sent[0].url.split("/").at(-1)!;
    await post("/reset-password", { token, newPassword: "Otro-Secreto9" });

    // Signed out, with the revoked session (still in its cookie cache), or in another account.
    await signUp("other@x.com");
    for (const cookie of ["", attacker, await signIn("other@x.com")]) {
      const response = await auth.handler(new Request(change, { headers: { cookie } }));
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        "/es/settings?email=updated&error=SIGN_IN_FIRST"
      );
    }
    expect(await prisma.user.findUnique({ where: { email: "owner@x.com" } })).not.toBeNull();
    expect(await prisma.user.findUnique({ where: { email: "attacker@y.com" } })).toBeNull();
  });

  test("a Google sign-in doesn't join an existing account by itself", () => {
    expect(auth.options.account.accountLinking.disableImplicitLinking).toBe(true);
  });

  test("a name longer than a name is refused", async () => {
    const body = { email: "long@x.com", password: PASSWORD, name: "x".repeat(81) };
    const response = await post("/sign-up/email", body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "NAME_TOO_LONG" });
  });

  test("the confirmation link can be sent again", async () => {
    await signUp("eve@x.com");
    env.sent.length = 0;
    const response = await post("/send-verification-email", { email: "eve@x.com" });
    expect(response.status).toBe(200);
    expect(env.sent.map((m) => m.to)).toEqual(["eve@x.com"]);
  });

  describe("temporary inboxes", () => {
    test.each(["temp@10minutemail.com", "temp@mailinator.com", "Temp@YOPMAIL.com"])(
      "signing up with %s is refused and nothing is created",
      async (email) => {
        const response = await signUp(email);
        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({ code: "DISPOSABLE_EMAIL" });
        expect(await prisma.user.findFirst({ where: { email: email.toLowerCase() } })).toBeNull();
      }
    );

    test("changing the email to one is refused too", async () => {
      await signUp("fay@x.com");
      const cookie = await signIn("fay@x.com");
      env.sent.length = 0;
      const response = await post("/change-email", { newEmail: "fay@guerrillamail.com" }, cookie);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: "DISPOSABLE_EMAIL" });
      expect(env.sent).toHaveLength(0);
    });
  });
});
