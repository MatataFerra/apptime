import { beforeEach, describe, expect, test, vi } from "vitest";

const db = vi.hoisted(() => {
  function model() {
    return {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: 1 })),
      updateMany: vi.fn(),
    };
  }
  return {
    tax: model(),
    contribution: model(),
    hourly: model(),
    production: model(),
    shift: model(),
    employer: model(),
  };
});
const owner = vi.hoisted(() => vi.fn());

vi.mock("#/prisma/client", () => ({ default: db }));
vi.mock("@/services/User", () => ({ default: { getSessionOwner: owner } }));

import onCreateTrackJob from "@/server-actions/create-track";
import onCreateHourlyShift from "@/server-actions/hourly-job";
import onCreateProductionShift from "@/server-actions/production-job";

const common = {
  startDate: new Date(2026, 9, 5, 8).toString(),
  endDate: new Date(2026, 9, 5, 16).toString(),
  name: "Packhouse",
  isPublicHoliday: false,
  taxes: [],
  contributions: [],
};
const hourly = { ...common, hourValue: 25, unpaidBreaks: 30, isWorked: false };
const production = { ...common, itemValue: 2, itemQuantity: 50, publicHolidayWorked: false };
function taxes(n: number) {
  return Array.from({ length: n }, (_, i) => ({ name: `T${i}`, value: 1, description: null }));
}

describe.each([
  ["hourly", (x: object) => onCreateHourlyShift({ ...hourly, ...x } as never), db.hourly],
  [
    "production",
    (x: object) => onCreateProductionShift({ ...production, ...x } as never),
    db.production,
  ],
])("saving one %s shift", (_kind, save, model) => {
  beforeEach(() => {
    vi.clearAllMocks();
    owner.mockResolvedValue({ id: "u1", shifts: { id: 7 } });
  });

  test("a normal one is saved in the user's container", async () => {
    expect(await save({ taxes: taxes(20) })).toMatchObject({ response: true });
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ shiftId: 7 }) })
    );
  });

  test.each([
    ["too many taxes", { taxes: taxes(21) }],
    ["a tax over 100%", { taxes: [{ name: "T", value: 101, description: null }] }],
    ["a date that isn't one", { startDate: "nope" }],
    ["an endless name", { name: "x".repeat(121) }],
  ])("%s: refused, nothing written", async (_case, extra) => {
    expect(await save(extra)).toBeNull();
    expect(model.create).not.toHaveBeenCalled();
    expect(db.tax.create).not.toHaveBeenCalled();
  });

  test("without a container it's refused instead of saved with no owner", async () => {
    owner.mockResolvedValue({ id: "u1", shifts: null });
    expect(await save({})).toBeNull();
    expect(model.create).not.toHaveBeenCalled();
  });
});

describe("starting a shift on the live clock", () => {
  const track = {
    startDate: common.startDate,
    endDate: null,
    name: null,
    amount: 0,
    notes: "",
    isClosed: false,
    isPublicHoliday: false,
    publicHolidayWorked: false,
    holidayRate: null,
    hourValue: 25,
    unpaidBreaks: 30,
    shiftId: 999,
    currency: null,
    employerId: null,
    source: "track",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    owner.mockResolvedValue({ id: "u1", shifts: { id: 7 } });
  });

  test("a normal one is saved in the user's container, whatever the client sent", async () => {
    expect(await onCreateTrackJob(track)).toMatchObject({ response: true });
    expect(db.hourly.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ shiftId: 7 }) })
    );
  });

  test.each([
    ["a date that isn't one", { startDate: "nope" }],
    ["a negative rate", { hourValue: -5 }],
    ["an unknown source", { source: "x".repeat(1000) }],
  ])("%s: refused, nothing written", async (_case, extra) => {
    expect(await onCreateTrackJob({ ...track, ...extra })).toBeNull();
    expect(db.hourly.create).not.toHaveBeenCalled();
  });
});
