import { expect, test } from "vitest";

import { leftRunning, likelyFinish } from "@/utils/helpers/leftRunning";

const start = new Date(2026, 10, 2, 22);

test("a shift counts as left running from 24 hours on", () => {
  expect(leftRunning(start, new Date(2026, 10, 3, 21, 59))).toBe(false);
  expect(leftRunning(start, new Date(2026, 10, 3, 22))).toBe(true);
  expect(leftRunning(null, new Date())).toBe(false);
});

test.each([
  ["the usual length", 6 * 60, new Date(2026, 10, 3, 4)],
  ["8 hours without one", null, new Date(2026, 10, 3, 6)],
  ["8 hours when the usual one is over a day", 30 * 60, new Date(2026, 10, 3, 6)],
])("the suggested finish is %s", (_case, usual, expected) => {
  expect(likelyFinish(start, usual)).toEqual(expected);
});
