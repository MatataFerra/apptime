// @vitest-environment node
import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/utils/auth", () => ({ auth: { api: { getSession: vi.fn(async () => null) } } }));

import { pagePolicy } from "@/utils/security/csp";
import { THEME_SCRIPT } from "@/utils/theme";

import proxy from "@/proxy";
import nextConfig from "#/next.config.js";

function scriptSrc(policy: string) {
  return policy.split("; ").find((directive) => directive.startsWith("script-src"))!;
}

describe("Content-Security-Policy of the pages", () => {
  test("a new nonce each time, and no way in for injected scripts", () => {
    const [one, two] = [scriptSrc(pagePolicy()), scriptSrc(pagePolicy())];
    expect(one).toMatch(/'nonce-[A-Za-z0-9+/]{22}=='/);
    expect(one).not.toBe(two);
    expect(one).not.toMatch(/unsafe-inline|unsafe-eval|https?:|\*/);
  });

  test("the theme script is allowed by its content", () => {
    const hash = createHash("sha256").update(THEME_SCRIPT).digest("base64");
    expect(scriptSrc(pagePolicy())).toContain(`'sha256-${hash}'`);
  });

  // The proxy's header replaces the one in next.config.js.
  test("it keeps everything next.config.js sets", async () => {
    const [{ headers }] = await nextConfig.headers!();
    const base = headers.find((h: { key: string }) => h.key === "Content-Security-Policy")!.value;
    for (const directive of base.split("; ")) expect(pagePolicy().split("; ")).toContain(directive);
  });

  test("Next and the browser get the same policy", async () => {
    const request = new NextRequest("http://localhost:3000/en/login", {
      headers: { "user-agent": "iPhone Mobile" },
    });
    const response = await proxy(request);
    const policy = response.headers.get("content-security-policy");
    expect(policy).toContain("script-src");
    expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
  });
});
