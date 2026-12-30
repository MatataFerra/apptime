import { beforeEach, expect, test, vi } from "vitest";

const db = vi.hoisted(() => ({
  hourly: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  production: { findMany: vi.fn() },
}));

vi.mock("#/prisma/client", () => ({ default: db }));
vi.mock("@/services/User", () => ({
  default: { getSessionOwner: vi.fn(async () => ({ id: "u1", shifts: { id: 7 } })) },
}));

import onUpdateTrackStart from "@/server-actions/update-track-start";

const HOUR = 3600_000;
function ago(hours: number) {
  return new Date(Date.now() - hours * HOUR).toString();
}

beforeEach(() => {
  vi.clearAllMocks();
  db.hourly.findFirst.mockResolvedValue({ id: 3, startDate: ago(2) });
  db.hourly.findMany.mockResolvedValue([]);
  db.production.findMany.mockResolvedValue([]);
  db.hourly.update.mockResolvedValue({ id: 3 });
});

test("moves the start of the user's running shift", async () => {
  const startDate = ago(4);
  expect(await onUpdateTrackStart({ id: 3, startDate })).toEqual({ response: true });
  expect(db.hourly.findFirst.mock.calls[0][0].where).toEqual({
    id: 3,
    isClosed: false,
    shift: { userId: "u1" },
  });
  expect(db.hourly.update.mock.calls[0][0]).toMatchObject({
    where: { id: 3 },
    data: { startDate },
  });
});

test("someone else's shift, or a finished one, isn't touched", async () => {
  db.hourly.findFirst.mockResolvedValue(null);
  expect(await onUpdateTrackStart({ id: 3, startDate: ago(4) })).toBeNull();
  expect(db.hourly.update).not.toHaveBeenCalled();
});

test.each([
  ["in the future", ago(-1)],
  ["that isn't a date", "soon"],
])("a start %s is refused", async (_case, startDate) => {
  expect(await onUpdateTrackStart({ id: 3, startDate })).toBeNull();
  expect(db.hourly.update).not.toHaveBeenCalled();
});

test("an earlier start can't run into another shift", async () => {
  db.production.findMany.mockResolvedValue([{ startDate: ago(6), endDate: ago(3) }]);
  expect(await onUpdateTrackStart({ id: 3, startDate: ago(4) })).toEqual({
    response: false,
    overlap: true,
  });
  // The running shift isn't compared with itself.
  expect(db.hourly.findMany.mock.calls[0][0].where).toEqual({ shiftId: 7, id: { not: 3 } });
});

test("a later start adds no time, so there's nothing to run into", async () => {
  db.production.findMany.mockResolvedValue([{ startDate: ago(1.5), endDate: ago(-3) }]);
  expect(await onUpdateTrackStart({ id: 3, startDate: ago(1) })).toEqual({ response: true });
});
