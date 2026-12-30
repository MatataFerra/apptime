import { expect, test } from "vitest";

import HourlyService from "@/services/Shift/Hourly";

function pay(start: Date, end: Date, extra = {}) {
  return new HourlyService({
    startDate: start.toString(),
    endDate: end.toString(),
    hourValue: 10,
    unpaidBreaks: 0,
    ...extra,
  } as never).calculateEarnings();
}

const monday = new Date(2026, 10, 2, 9);

test.each([
  ["same day", new Date(2026, 10, 2, 17), 80],
  ["past midnight", new Date(2026, 10, 3, 10), 250],
  // Used to pay only the first and last day: 250.
  ["two midnights", new Date(2026, 10, 4, 10), 490],
])("%s: every hour is paid", (_case, end, expected) => {
  expect(pay(monday, end)).toBe(expected);
});

test("a worked holiday still raises only the first day", () => {
  const holiday = { isPublicHoliday: true, publicHolidayWorked: true, holidayRate: 2 };
  // 15 h on the 2nd at double, 34 h after it.
  expect(pay(monday, new Date(2026, 10, 4, 10), holiday)).toBe(15 * 20 + 34 * 10);
});
