import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

const finish = vi.fn();
const shift = { id: 3 };

vi.mock("@/hooks/useFinishShift", () => ({ default: () => ({ finish, finishing: false }) }));
vi.mock("@/hooks/useTrack", () => ({
  default: () => ({ getShift: () => shift, shiftUnclosed: { shift } }),
}));

import FinishButton from "@/components/structures/Track/Flow/Finish/Button";

import { renderWithIntl } from "#/__test__/utils/intl";

beforeEach(() => {
  finish.mockClear();
  renderWithIntl(<FinishButton buttonStatus={{ disabled: false, apply_variant: false }} />);
  fireEvent.click(screen.getByRole("button", { name: "Finish shift" }));
});

test("asks before closing the shift", () => {
  expect(finish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^Finish at/ }));
  expect(finish).toHaveBeenCalledExactlyOnceWith(shift);
});

test("Keep going leaves it running", () => {
  fireEvent.click(screen.getByRole("button", { name: "Keep going" }));
  expect(finish).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Finish shift" })).toBeInTheDocument();
});
