// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userId: vi.fn(async () => "u1" as string | null),
  table: vi.fn(async (_from: string, _to: string, _quotes: string[]) => ({})),
  limit: vi.fn(async () => true),
}));
vi.mock("@/utils/auth/session", () => ({ getRequestUserId: mocks.userId }));
vi.mock("@/services/ExchangeRates", () => ({ getRateTable: mocks.table }));
vi.mock("@/services/RateLimit", () => ({ consumeRateLimit: mocks.limit }));

import { GET } from "@/app/api/rates/route";

function get(from: string, to: string) {
  return GET(new NextRequest(`http://localhost/api/rates?from=${from}&to=${to}&quotes=USD`));
}

describe("GET /api/rates", () => {
  beforeEach(() => vi.clearAllMocks());

  test("a normal range goes through as asked", async () => {
    expect((await get("2026-01-01", "2026-06-30")).status).toBe(200);
    expect(mocks.table).toHaveBeenCalledWith("2026-01-01", "2026-06-30", ["USD"]);
  });

  test("a longer range is cut to its last 5 years", async () => {
    expect((await get("1999-01-04", "2026-06-30")).status).toBe(200);
    expect(mocks.table).toHaveBeenCalledWith("2021-06-30", "2026-06-30", ["USD"]);
  });

  test.each(["2025-99-99", "2025-02-30", "x"])("%s isn't a day: 400", async (from) => {
    expect((await get(from, "2026-06-30")).status).toBe(400);
    expect(mocks.table).not.toHaveBeenCalled();
  });

  test("over the limit it's a 429 and nothing is read", async () => {
    mocks.limit.mockResolvedValueOnce(false);
    expect((await get("2026-01-01", "2026-06-30")).status).toBe(429);
    expect(mocks.table).not.toHaveBeenCalled();
  });
});
