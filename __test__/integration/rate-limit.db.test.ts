// @vitest-environment node
/**
 * Rate limiting on a real SQLite database (every migration applied to a
 * temp file): Better Auth's limiter with storage "database", and our own
 * limit on the reset password email. NODE_ENV is "production" here because
 * Better Auth only turns its limiter on in production.
 */
import { createClient } from "@libsql/client";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

const env = vi.hoisted(() => {
  const { mkdtempSync } = require("fs");
  const { tmpdir } = require("os");
  const { join } = require("path");

  const url = `file:${join(mkdtempSync(join(tmpdir(), "apptime-rl-")), "test.db")}`;
  process.env.TURSO_ON = "true";
  process.env.TURSO_DATABASE_URL = url;
  process.env.TURSO_AUTH_TOKEN = "";
  process.env.BETTER_AUTH_SECRET = "test-secret-that-is-long-enough-1234567890";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  (process.env as Record<string, string>).NODE_ENV = "production";
  return {
    url,
    headers: new Headers(),
    emails: [] as string[],
  };
});

vi.mock("next/headers", () => ({
  headers: async () => env.headers,
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
}));
vi.mock("server-only", () => ({}));
// The email's React template needs the dev JSX runtime, which NODE_ENV=production swaps out.
vi.mock("@/components/ui/EmailTemplate", () => ({
  EmailTemplate: () => null,
  VerifyEmailTemplate: () => null,
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async ({ to }: { to: string }) => {
        env.emails.push(to);
        return { data: { id: "email-1" }, error: null };
      },
    };
  },
}));

import { consumeRateLimit } from "@/services/RateLimit";

import { auth } from "@/utils/auth";

import onSendEmailToResetPassword from "@/server-actions/send-email-reset-password";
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

function signInRequest(ip: string, password: string) {
  return new Request("http://localhost:3000/api/auth/sign-in/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({ email: "ana@x.com", password }),
  });
}

describe("rate limiting on a real database", () => {
  beforeAll(async () => {
    await migrate();
    await auth.api.signUpEmail({ body: { email: "ana@x.com", password: PASSWORD, name: "Ana" } });
  });

  beforeEach(async () => {
    await prisma.actionRateLimit.deleteMany();
    env.emails.length = 0;
    env.headers = new Headers({ "x-forwarded-for": "203.0.113.1" });
  });

  describe("Better Auth (storage: database)", () => {
    test("sign-in: the 4th try in 10 s from one IP is a 429, counted in the RateLimit table", async () => {
      const statuses = [];
      for (let i = 0; i < 4; i++) {
        statuses.push((await auth.handler(signInRequest("198.51.100.7", "wrong-pass"))).status);
      }
      expect(statuses.slice(0, 3)).not.toContain(429);
      expect(statuses[3]).toBe(429);

      const rows = await prisma.rateLimit.findMany();
      expect(rows.some((row) => row.key.includes("198.51.100.7"))).toBe(true);
    });

    test("another IP still gets through", async () => {
      const response = await auth.handler(signInRequest("198.51.100.8", PASSWORD));
      expect(response.status).toBe(200);
    });
  });

  describe("consumeRateLimit", () => {
    test("allows max per window, then refuses, then a new window starts", async () => {
      const rule = { window: 60, max: 2 };
      expect(await consumeRateLimit("k", rule)).toBe(true);
      expect(await consumeRateLimit("k", rule)).toBe(true);
      expect(await consumeRateLimit("k", rule)).toBe(false);
      expect(await consumeRateLimit("other", rule)).toBe(true);

      // Move the window into the past: the next request opens a new one.
      await prisma.actionRateLimit.update({
        where: { key: "k" },
        data: { windowStart: new Date(Date.now() - 61_000) },
      });
      expect(await consumeRateLimit("k", rule)).toBe(true);
      expect((await prisma.actionRateLimit.findUniqueOrThrow({ where: { key: "k" } })).count).toBe(
        1
      );
    });

    test("rows out of use for a day are dropped when a new key shows up", async () => {
      function ago(hours: number) {
        return new Date(Date.now() - hours * 60 * 60 * 1000);
      }
      await prisma.actionRateLimit.createMany({
        data: [
          { key: "reset-email:to:old@x.com", count: 3, windowStart: ago(25) },
          { key: "reset-email:to:recent@x.com", count: 3, windowStart: ago(0.5) },
        ],
      });
      await consumeRateLimit("new-key", { window: 60, max: 1 });
      const keys = (await prisma.actionRateLimit.findMany()).map((row) => row.key);
      expect(keys.sort()).toEqual(["new-key", "reset-email:to:recent@x.com"]);
    });

    // A burst arriving together used to all fall into "open a new window"
    // and every request was let through.
    async function burst(key: string, rule: { window: number; max: number }, size = 30) {
      const results = await Promise.all(
        Array.from({ length: size }, () => consumeRateLimit(key, rule))
      );
      return results.filter(Boolean).length;
    }

    test("a concurrent burst on a new key gets exactly max", async () => {
      expect(await burst("race-new", { window: 60, max: 3 })).toBe(3);
      expect(
        (await prisma.actionRateLimit.findUniqueOrThrow({ where: { key: "race-new" } })).count
      ).toBe(3);
    });

    test("a concurrent burst when the window has just ended gets exactly max", async () => {
      await prisma.actionRateLimit.create({
        data: { key: "race-old", count: 3, windowStart: new Date(Date.now() - 61_000) },
      });
      expect(await burst("race-old", { window: 60, max: 3 })).toBe(3);
    });

    test("a concurrent burst on a full window gets nothing", async () => {
      await prisma.actionRateLimit.create({
        data: { key: "race-full", count: 3, windowStart: new Date() },
      });
      expect(await burst("race-full", { window: 60, max: 3 })).toBe(0);
    });
  });

  describe("sign up", () => {
    test("20 per IP per hour, on top of Better Auth's 3 every 10 s", async () => {
      const statuses = [];
      for (let i = 0; i < 21; i++) {
        // Better Auth's own window, out of the way.
        await prisma.rateLimit.deleteMany();
        const response = await auth.handler(
          new Request("http://localhost:3000/api/auth/sign-up/email", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: "http://localhost:3000",
              "x-forwarded-for": "198.51.100.50",
            },
            body: JSON.stringify({ email: `new${i}@x.com`, password: PASSWORD, name: "New" }),
          })
        );
        statuses.push(response.status);
      }
      expect(statuses.slice(0, 20).every((status) => status === 200)).toBe(true);
      expect(statuses[20]).toBe(429);
      expect(await prisma.user.findUnique({ where: { email: "new20@x.com" } })).toBeNull();
    }, 30_000);
  });

  describe("reset password email", () => {
    test("3 per address per hour, whatever the casing", async () => {
      const results = [];
      for (const email of ["ana@x.com", "ANA@x.com", " ana@x.com", "ana@x.com"]) {
        // A different IP each time, so only the per-address limit applies.
        env.headers = new Headers({ "x-forwarded-for": `203.0.113.${results.length + 10}` });
        results.push((await onSendEmailToResetPassword(email, "en")).response);
      }
      expect(results).toEqual([true, true, true, false]);
      expect(env.emails).toHaveLength(3);
    });

    test("10 per IP per hour, across addresses", async () => {
      const results = [];
      for (let i = 0; i < 11; i++) {
        results.push((await onSendEmailToResetPassword(`nobody${i}@x.com`, "en")).response);
      }
      expect(results.slice(0, 10).every(Boolean)).toBe(true);
      expect(results[10]).toBe(false);
    });

    // Better Auth's own endpoints reach the same email callbacks and only
    // limit per IP. Each request below comes from a new IP, so only the
    // per-recipient budget in the callbacks applies.
    let nextIp = 100;
    function authPost(path: string, body: object) {
      return auth.handler(
        new Request(`http://localhost:3000/api/auth${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            "x-forwarded-for": `198.51.100.${nextIp++}`,
          },
          body: JSON.stringify(body),
        })
      );
    }

    test("POST /api/auth/request-password-reset: 3 emails per address per hour", async () => {
      for (let i = 0; i < 5; i++) {
        const response = await authPost("/request-password-reset", {
          email: i % 2 ? "ANA@x.com" : "ana@x.com",
          redirectTo: "/en/reset",
        });
        // Same answer whether or not the email went out.
        expect(response.status).toBe(200);
      }
      expect(env.emails).toEqual(["ana@x.com", "ana@x.com", "ana@x.com"]);
    });

    test("POST /api/auth/send-verification-email: 3 emails per address per hour", async () => {
      for (let i = 0; i < 5; i++) {
        const response = await authPost("/send-verification-email", { email: "ana@x.com" });
        expect(response.status).toBe(200);
      }
      expect(env.emails).toEqual(["ana@x.com", "ana@x.com", "ana@x.com"]);
    });

    test("the reset budget doesn't use up the verification one", async () => {
      for (let i = 0; i < 3; i++) {
        await authPost("/request-password-reset", { email: "ana@x.com", redirectTo: "/en/reset" });
      }
      await authPost("/send-verification-email", { email: "ana@x.com" });
      expect(env.emails).toHaveLength(4);
    });

    test("when limited, it says so and sends nothing", async () => {
      for (let i = 0; i < 3; i++) await onSendEmailToResetPassword("ana@x.com", "en");
      env.emails.length = 0;
      expect(await onSendEmailToResetPassword("ana@x.com", "en")).toEqual({
        response: false,
        error: "too_many_attempts",
      });
      expect(env.emails).toHaveLength(0);
    });
  });
});
