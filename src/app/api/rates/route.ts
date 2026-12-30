import { parseISO, subYears } from "date-fns";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getRateTable } from "@/services/ExchangeRates";
import { dayKey } from "@/services/ExchangeRates/convert";
import { consumeRateLimit } from "@/services/RateLimit";

import { getRequestUserId } from "@/utils/auth/session";

/** A real calendar day (2025-99-99 isn't one), YYYY-MM-DD. */
const Day = z.iso.date();
/**
 * Longest range answered: each day is a row per currency. Older days are
 * left out and the client converts them with the earliest rate it gets.
 */
const MAX_YEARS = 5;
/** The app asks once an hour per range; this leaves plenty of room. */
const PER_USER = { window: 10 * 60, max: 60 };

const Query = z.object({
  from: Day,
  to: Day,
  quotes: z
    .string()
    .regex(/^[A-Za-z]{3}(,[A-Za-z]{3}){0,9}$/)
    .transform((value) => value.split(",")),
});

/**
 * Daily exchange rates (EUR based) for the days and currencies asked,
 * from the ExchangeRate table (filled from Frankfurter as needed).
 */
export async function GET(req: NextRequest) {
  const userId = await getRequestUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = Query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const today = dayKey(new Date());
  const to = parsed.data.to > today ? today : parsed.data.to;
  const oldest = dayKey(subYears(parseISO(to), MAX_YEARS));
  const from = [parsed.data.from, oldest, "1999-01-04"].sort().at(-1)!;
  if (from > to) return NextResponse.json({ base: "EUR", rates: {} });

  if (!(await consumeRateLimit(`rates:user:${userId}`, PER_USER))) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(PER_USER.window) } }
    );
  }

  const rates = await getRateTable(from, to, parsed.data.quotes);
  return NextResponse.json(
    { base: "EUR", rates },
    // Rates for past days don't change; the browser can keep them a while.
    { headers: { "Cache-Control": "private, max-age=3600" } }
  );
}
