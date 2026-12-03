import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import DateHumanizer from "@/services/Date";

import useFormatAndAddTime from "@/hooks/useFormatAndAddTime";

/** Runs `fn` with the process in another time zone (Node picks TZ changes up at runtime). */
function inTimeZone<T>(tz: string, fn: () => T): T {
  const previous = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

describe("DateHumanizer", () => {
  describe("setStrategy", () => {
    test("should set the strategy to 'today'", () => {
      const humanizer = new DateHumanizer("distanceToNow");
      humanizer.setStrategy("today");
      expect(humanizer.strategy).toBe("today");
    });

    test("should set the strategy to 'distanceToNow'", () => {
      const humanizer = new DateHumanizer("today");
      humanizer.setStrategy("distanceToNow");
      expect(humanizer.strategy).toBe("distanceToNow");
    });

    test("should set the strategy to 'formatAndAddTime'", () => {
      const humanizer = new DateHumanizer("today");
      humanizer.setStrategy("formatAndAddTime");
      expect(humanizer.strategy).toBe("formatAndAddTime");
    });

    test("should throw an error for an invalid strategy", () => {
      const humanizer = new DateHumanizer("today");
      // @ts-ignore
      expect(() => humanizer.setStrategy("invalid")).toThrow("Estrategia no válida");
    });
  });

  describe("humanizeDate", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test("should humanize the date using the 'today' strategy", () => {
      const humanizer = new DateHumanizer("today");
      const date = new Date(2022, 0, 1);
      expect(humanizer.humanizeDate(date, { locale: "es" })).toBe("sáb 1º, enero 2022");
    });

    test("should humanize the date using the 'distanceToNow' strategy", () => {
      vi.useFakeTimers({ now: new Date(2024, 5, 1) });
      const humanizer = new DateHumanizer("distanceToNow");
      const date = new Date(2022, 0, 1);

      expect(humanizer.humanizeDate(date, { locale: "es" })).toBe("hace más de 2 años");
    });

    test("should throw an error for an invalid strategy", () => {
      // @ts-ignore
      const humanizer = new DateHumanizer("invalid");
      const date = new Date("2022-01-01T00:00:00Z");
      expect(() => humanizer.humanizeDate(date, { locale: "en" })).toThrow("Estrategia no válida");
    });

    test("should format and add time to the date using the 'formatAndAddTime' strategy", () => {
      const humanizer = new DateHumanizer("formatAndAddTime");
      const date = new Date(2022, 0, 1, 18, 45);
      const result = humanizer.humanizeDate(date, { time: "12:00" });

      expect(new Date(result).getTime()).toBe(new Date(2022, 0, 1, 12, 0).getTime());
    });

    test.each(["America/Argentina/Buenos_Aires", "UTC", "Australia/Sydney", "Pacific/Auckland"])(
      "'formatAndAddTime' keeps the local day in %s",
      (tz) => {
        inTimeZone(tz, () => {
          const humanizer = new DateHumanizer("formatAndAddTime");
          // Late evening: the UTC day is already the next one west of UTC.
          const result = new Date(
            humanizer.humanizeDate(new Date(2026, 11, 3, 22, 0), { time: "08:30" })
          );

          expect([result.getFullYear(), result.getMonth(), result.getDate()]).toEqual([
            2026, 11, 3,
          ]);
          expect([result.getHours(), result.getMinutes()]).toEqual([8, 30]);
        });
      }
    );
  });
});

describe("useFormatAndAddTime", () => {
  test.each(["America/Argentina/Buenos_Aires", "UTC", "Australia/Sydney", "Pacific/Auckland"])(
    "joins the form's day and time without moving the day in %s",
    (tz) => {
      inTimeZone(tz, () => {
        const { result } = renderHook(() =>
          useFormatAndAddTime({ date: "2026-12-03", time: "08:30" })
        );
        const value = new Date(result.current);

        expect([value.getFullYear(), value.getMonth(), value.getDate()]).toEqual([2026, 11, 3]);
        expect([value.getHours(), value.getMinutes()]).toEqual([8, 30]);
      });
    }
  );
});
