import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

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
