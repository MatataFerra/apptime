import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { format } from "date-fns";
import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), updateShift: vi.fn(), overlap: vi.fn() }));

vi.mock("@/server-actions/update-track-start", () => ({ default: mocks.save }));
vi.mock("@/services/Toast", () => ({ default: vi.fn() }));
vi.mock("@/hooks/useTrack", () => ({ default: () => ({ updateShift: mocks.updateShift }) }));
vi.mock("@/components/structures/ShiftForms/useOverlap", () => ({ default: mocks.overlap }));

import StartTime from "@/components/structures/Track/Monitor/StartTime";

import { renderWithIntl } from "#/__test__/utils/intl";

const start = new Date(Date.now() - 3600_000);

beforeEach(() => {
  mocks.save.mockReset().mockResolvedValue({ response: true });
  mocks.updateShift.mockReset();
  mocks.overlap.mockReset().mockReturnValue(null);
});

function change(offset: number) {
  const next = new Date(Date.now() + offset);
  next.setSeconds(0, 0);
  renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <StartTime shiftId={3} start={start} />
    </QueryClientProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: /Change the start time/ }));
  fireEvent.change(screen.getByLabelText("Start"), {
    target: { value: format(next, "yyyy-MM-dd'T'HH:mm") },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  return next;
}

test("moves the start and closes", async () => {
  const next = change(-3 * 3600_000);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(mocks.save).toHaveBeenCalledWith({ id: 3, startDate: next.toString() });
  expect(mocks.updateShift).toHaveBeenCalledWith({ id: 3, startDate: next.toString() });
});

test("a start in the future is refused", () => {
  change(3600_000);
  expect(screen.getByText("That time hasn't come yet.")).toBeInTheDocument();
  expect(mocks.save).not.toHaveBeenCalled();
});

test("one that runs into another shift isn't sent", () => {
  mocks.overlap.mockReturnValue("It overlaps Picking");
  change(-3 * 3600_000);
  expect(screen.getByText("It overlaps Picking")).toBeInTheDocument();
  expect(mocks.save).not.toHaveBeenCalled();
});

test("without connection it says so and keeps the time", async () => {
  mocks.save.mockRejectedValue(new TypeError("Failed to fetch"));
  change(-3 * 3600_000);
  expect(await screen.findByText(/Couldn't change the time/)).toBeInTheDocument();
  expect(mocks.updateShift).not.toHaveBeenCalled();
});
