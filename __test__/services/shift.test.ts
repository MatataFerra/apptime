import type { Hourly, Production } from "@prisma/client";
import { addDays, addMinutes } from "date-fns";
import cloneDeep from "lodash/cloneDeep";
import { describe, expect, test } from "vitest";

import ShiftService from "@/services/Shift";

import { now } from "@/utils/constants";

import shiftMock from "#/mocks/shift.prisma.json";

const DIFFERENCE_SHIFT = 300;
/** Leaves room for an 8 h shift before midnight, whatever time the suite runs. */
const DAY_START = new Date(2024, 0, 10, 9, 0);

describe("ShiftService", () => {
  describe("Check if shift builds correctly", () => {
    let start = addMinutes(now, -DIFFERENCE_SHIFT).toString();

    const PRODUCTION_SHIFT_MOCK: Production = {
      startDate: start,
      endDate: null,
      name: "Seasonal work in farm",
      itemValue: 10,
      itemQuantity: 10,
      amount: 0,
      isClosed: false,
      id: 1,
      isPublicHoliday: false,
      notes: "",
      publicHolidayWorked: false,
      holidayRate: null,
      shiftId: 1,
      currency: null,
      employerId: null,
    };

    const HOURLY_SHIFT_MOCK: Hourly = {
      startDate: start,
      endDate: null,
      name: "Permanent work in factory",
      hourValue: 10,
      amount: 0,
      isClosed: false,
      id: 1,
      isPublicHoliday: false,
      notes: "",
      publicHolidayWorked: false,
      holidayRate: null,
      unpaidBreaks: 0,
      shiftId: 1,
      currency: null,
      employerId: null,
      source: null,
    };

    test("should return the same production shift", () => {
      const shift = new ShiftService(PRODUCTION_SHIFT_MOCK).build();

      expect(shift).toEqual(PRODUCTION_SHIFT_MOCK);
    });

    test("should return the same hourly shift", () => {
      const shift = new ShiftService(HOURLY_SHIFT_MOCK).build();

      expect(shift).toEqual(HOURLY_SHIFT_MOCK);
    });

    test("endData should be null", () => {
      const shift = new ShiftService(HOURLY_SHIFT_MOCK).build();

      expect(shift.endDate).toBeNull();
    });

    test("should return the same shift with the updated status and the endDate updated", () => {
      const shift = new ShiftService({ ...HOURLY_SHIFT_MOCK, endDate: now.toString() })
        .closeShift()
        .build();
      const deepCopy = cloneDeep(HOURLY_SHIFT_MOCK);
      const merge_isClosed = { ...deepCopy, isClosed: true, endDate: now.toString() };

      expect(shift).toEqual(merge_isClosed);
    });

    test("should return the shift with all transformations", () => {
      const shift = new ShiftService({ ...HOURLY_SHIFT_MOCK, isClosed: true })
        .closeShift()
        .checkPublicHoliday()
        .differenceInMinsBetweenStartAndEnd()
        .build();

      expect(shift).toEqual<Hourly>({
        id: HOURLY_SHIFT_MOCK.id,
        startDate: start,
        name: "Permanent work in factory",
        isPublicHoliday: false,
        notes: HOURLY_SHIFT_MOCK.notes,
        publicHolidayWorked: false,
        holidayRate: null,
        isClosed: true,
        endDate: now.toString(),
        amount: DIFFERENCE_SHIFT,
        hourValue: 10,
        unpaidBreaks: 0,
        shiftId: 1,
        currency: null,
        employerId: null,
        source: null,
      });
    });

    test("should return the endDate with different value", () => {
      const shift = new ShiftService({
        ...HOURLY_SHIFT_MOCK,
        startDate: start,
        endDate: addDays(now, 1).toString(),
      })
        .closeShift()
        .build();

      expect(shift.endDate).not.toBe(HOURLY_SHIFT_MOCK.endDate);
      expect(shift.endDate).toBe(addDays(now, 1).toString());
      expect(shift.endDate).not.toBe(now.toString());
      expect(HOURLY_SHIFT_MOCK.endDate).toBeNull();
    });

    test("should build a production shift", () => {
      const shift = new ShiftService({
        ...PRODUCTION_SHIFT_MOCK,
        startDate: start,
        endDate: addDays(now, 1).toString(),
        itemValue: 10,
        itemQuantity: 10,
      })
        .closeShift()
        .build<Production>();

      expect(shift.itemValue).toBe(10);
      expect(shift.itemQuantity).toBe(10);
    });
  });

  describe("Should calculate earnings", () => {
    test("Should calculate the earnings of a shift", () => {
      const mock = {
        ...shiftMock.shift,
        shiftId: 1,
        currency: null,
        employerId: null,
        startDate: DAY_START.toString(),
        unpaidBreaks: 30,
        endDate: addMinutes(DAY_START, DIFFERENCE_SHIFT).toString(),
      };

      const shift = new ShiftService({ ...mock }).differenceInMinsBetweenStartAndEnd().build();

      const earnings = new ShiftService(shift).calculateEarnings();

      // (300 - 30) min at $10/h
      expect(earnings).toBeCloseTo(45, 2);
    });

    test("Should not lose a minute when the shift runs past midnight", () => {
      const start = new Date(2024, 0, 10, 22, 0);
      const mock = {
        ...shiftMock.shift,
        shiftId: 1,
        currency: null,
        employerId: null,
        startDate: start.toString(),
        unpaidBreaks: 30,
        endDate: addMinutes(start, DIFFERENCE_SHIFT).toString(),
      };

      const shift = new ShiftService({ ...mock }).differenceInMinsBetweenStartAndEnd().build();

      expect(new ShiftService(shift).calculateEarnings()).toBeCloseTo(45, 2);
    });

    test("Should calculate the earnings of a shift with 2 unpaid breaks", () => {
      const mock = {
        ...shiftMock.shift,
        startDate: DAY_START.toString(),
        endDate: addMinutes(DAY_START, 480).toString(),
        unpaidBreaks: 60,
        shiftId: 1,
        currency: null,
        employerId: null,
      };

      const shift = new ShiftService({ ...mock }).differenceInMinsBetweenStartAndEnd().build();

      const earnings = new ShiftService(shift).calculateEarnings();

      // (480 - 60) min at $10/h
      expect(earnings).toBeCloseTo(70, 2);
    });

    test("Should calculate the earnings when user pass start and end dates instead shift", () => {
      const start = now.toString();
      const end = addMinutes(now, DIFFERENCE_SHIFT).toString();
      const { hourValue } = shiftMock.shift;

      const earnings = ShiftService.calculateEarnings({
        startDate: start,
        endDate: end,
        hourValue,
        isPublicHoliday: false,
      });
      expect(earnings).toBe(50);
    });

    test("Should calculate the earnings when user pass start and end dates instead shift and is public holiday", () => {
      const start = now.toString();
      const end = addMinutes(now, DIFFERENCE_SHIFT).toString();
      const { hourValue } = shiftMock.shift;

      const earnings = ShiftService.calculateEarnings({
        startDate: start,
        endDate: end,
        hourValue,
        isPublicHoliday: true,
      });

      expect(earnings).toBe(75);
    });

    test("Should calculate the earnings of a production shift", () => {
      const mock = {
        ...shiftMock.shift,
        shiftId: 1,
        currency: null,
        employerId: null,
        source: null,
        startDate: now.toString(),
        endDate: addMinutes(now, 480).toString(),
        itemValue: 10,
        itemQuantity: 10,
      };

      const shift = new ShiftService({ ...mock }).differenceInMinsBetweenStartAndEnd().build();

      const earnings = new ShiftService(shift).calculateEarnings();

      expect(earnings).toBe(100);
    });
    test("Should calculate the earnings of a shift when is public holiday", () => {
      const startDate = new Date(2024, 7, 5, 6, 0); // August 5, 2024, 22:00

      const mock = {
        ...shiftMock.shift,
        startDate: startDate.toString(),
        endDate: addMinutes(startDate, DIFFERENCE_SHIFT).toString(),
        isPublicHoliday: true,
        publicHolidayWorked: true,
        holidayRate: null,
        unpaidBreaks: 30,
        shiftId: 1,
        currency: null,
        employerId: null,
      };

      const shift = new ShiftService({ ...mock })
        .checkPublicHoliday()
        .differenceInMinsBetweenStartAndEnd()
        .build();

      const earnings = new ShiftService(shift).calculateEarnings();

      expect(earnings).toBe(70);
    });
    test("Should calculate the earnings of a shift that spans multiple days during a public holiday", () => {
      // Mock date for the test
      const startDate = new Date(2024, 7, 5, 22, 0); // August 5, 2024, 22:00
      const endDate = new Date(2024, 7, 6, 6, 0); // August 6, 2024, 6:00

      // Mock data
      const mock = {
        startDate: startDate.toString(),
        endDate: endDate.toString(),
        publicHolidayWorked: true,
        holidayRate: null,
        hourValue: 20, // $20 per hour
        unpaidBreaks: 30, // 30 minutes
      };

      // Initialize the shift service with mock data
      const shift = new ShiftService(mock)
        .checkPublicHoliday()
        .differenceInMinsBetweenStartAndEnd()
        .build();

      // Calculate earnings
      const earnings = new ShiftService(shift).calculateEarnings();

      // Expected result calculation
      // Duration: 8 hours (480 minutes)
      // Unpaid Breaks: 30 minutes
      // Net Worked Time: 450 minutes
      // 120 min holiday pay (22:00 -> 00:00) * 1.5 = 180 min
      // 360 min regular pay - 30 min = 330 min
      // |__> 510 min * $20 / 60 = $170
      // Holiday Pay Rate: 50% extra (1.5 multiplier)

      expect(earnings).toBeCloseTo(170, 2);
    });
  });
});
