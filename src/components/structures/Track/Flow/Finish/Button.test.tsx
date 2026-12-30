import { fireEvent, screen } from "@testing-library/react";
import { addHours, format } from "date-fns";
import { beforeEach, describe, expect, test, vi } from "vitest";

const finish = vi.fn();
const discard = vi.fn();
const shift = { id: 3, startDate: "" };

vi.mock("@/hooks/useFinishShift", () => ({
  default: () => ({ finish, discard, finishing: false }),
}));
vi.mock("@/hooks/useTrack", () => ({
  default: () => ({ getShift: () => shift, shiftUnclosed: { shift } }),
}));

import FinishButton from "@/components/structures/Track/Flow/Finish/Button";

import { renderWithIntl } from "#/__test__/utils/intl";

beforeEach(() => {
  finish.mockClear();
  discard.mockClear();
  shift.startDate = new Date(Date.now() - 3 * 3600_000).toString();
});

function askToFinish() {
  renderWithIntl(<FinishButton buttonStatus={{ disabled: false, apply_variant: false }} />);
  fireEvent.click(screen.getByRole("button", { name: "Finish shift" }));
}

test("asks before closing the shift", () => {
  askToFinish();
  expect(finish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^Finish at/ }));
  expect(finish).toHaveBeenCalledExactlyOnceWith(shift);
});

test("Keep going leaves it running", () => {
  askToFinish();
  fireEvent.click(screen.getByRole("button", { name: "Keep going" }));
  expect(finish).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Finish shift" })).toBeInTheDocument();
});

test("one started by mistake is discarded, not saved", () => {
  shift.startDate = new Date().toString();
  askToFinish();
  expect(screen.getByRole("status")).toHaveTextContent("less than a minute");
  expect(screen.queryByRole("button", { name: /^Finish at/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Discard shift" }));
  expect(discard).toHaveBeenCalledExactlyOnceWith(shift);
  expect(finish).not.toHaveBeenCalled();
});

function typeFinish(date: Date) {
  fireEvent.click(screen.getByRole("button", { name: "I finished earlier" }));
  fireEvent.change(screen.getByLabelText("Finish"), {
    target: { value: format(date, "yyyy-MM-dd'T'HH:mm") },
  });
  fireEvent.click(screen.getByRole("button", { name: "Finish shift" }));
}

test("one left running can finish earlier than now", () => {
  askToFinish();
  const end = new Date(Date.now() - 3600_000);
  end.setSeconds(0, 0);
  typeFinish(end);
  expect(finish).toHaveBeenCalledExactlyOnceWith(shift, end);
});

test.each([
  ["before it started", -4 * 3600_000, "after start"],
  ["in the future", 3600_000, "hasn't come yet"],
])("a finish %s is refused next to the field", (_case, offset, message) => {
  askToFinish();
  typeFinish(new Date(Date.now() + offset));
  expect(finish).not.toHaveBeenCalled();
  expect(screen.getByText(new RegExp(message))).toBeInTheDocument();
});

test("under a day there's no notice", () => {
  shift.startDate = new Date(Date.now() - 23 * 3600_000).toString();
  askToFinish();
  expect(screen.queryByText(/Did you forget/)).toBeNull();
  expect(screen.getByRole("button", { name: /^Finish at/ })).toBeInTheDocument();
});

describe("a shift running for over a day", () => {
  beforeEach(() => {
    const start = new Date(Date.now() - 49 * 3600_000);
    start.setSeconds(0, 0);
    shift.startDate = start.toString();
  });

  test("says so before anything is tapped", () => {
    renderWithIntl(<FinishButton buttonStatus={{ disabled: false, apply_variant: false }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Did you forget to finish it?");
  });

  test("asks for the time, suggesting 8 hours after it started", () => {
    askToFinish();
    const suggested = addHours(new Date(shift.startDate), 8);
    expect(screen.getByLabelText("Finish")).toHaveValue(format(suggested, "yyyy-MM-dd'T'HH:mm"));
    expect(finish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Finish shift" }));
    expect(finish).toHaveBeenCalledExactlyOnceWith(shift, suggested);
  });

  test("can still finish now, for who really worked it", () => {
    askToFinish();
    fireEvent.click(screen.getByRole("button", { name: "I worked until now" }));
    expect(finish).toHaveBeenCalledExactlyOnceWith(shift);
  });
});
