import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { HourlyType } from "@/types";

const mocks = vi.hoisted(() => ({ edit: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/services/Toast", () => ({ default: vi.fn() }));
vi.mock("@/server-actions/edit-shift", () => ({ default: mocks.edit }));
vi.mock("@/hooks/useEmployers", () => ({ default: () => ({ employers: [], byId: new Map() }) }));
vi.mock("@/hooks/useMoney", () => ({
  default: () => (value: number) => `$${value.toFixed(2)}`,
  useCurrency: () => "AUD",
}));
vi.mock("@/hooks/useUser", () => ({ default: () => ({ data: null }) }));
vi.mock("@/hooks/useSalaryItems", () => ({
  default: () => ({
    isLoading: false,
    data: {
      salaryItems: {
        taxes: [{ id: 9, name: "Working holiday", value: 15, description: null }],
        contributions: [],
      },
    },
  }),
}));
vi.mock("@/components/structures/ShiftForms/EmployerSelect", () => ({ default: () => null }));

import Content from "@/components/structures/Dashboard/Table/Dialog/Content";
import EditHourly from "@/components/structures/Dashboard/Table/Dialog/Edit/Hourly";
import { useSalaryItemEdits } from "@/components/structures/Dashboard/Table/Dialog/store/salaryItemEdits";

import { renderWithIntl } from "#/__test__/utils/intl";

const shift = {
  id: 7,
  name: "Pruning",
  startDate: new Date(2026, 9, 14, 6).toString(),
  endDate: new Date(2026, 9, 14, 14).toString(),
  amount: 480,
  isPublicHoliday: false,
  publicHolidayWorked: false,
  isClosed: true,
  employerId: null,
  hourValue: 31.2,
  unpaidBreaks: 30,
  currency: "AUD",
  taxes: [],
  contributions: [{ id: 3, name: "Super", value: 12, description: null }],
} as unknown as HourlyType;

function Reset() {
  const { reset } = useSalaryItemEdits();
  return (
    <button type="button" onClick={reset}>
      reset
    </button>
  );
}

describe("a saved shift's pay adds up", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 18));
  });
  afterEach(() => vi.useRealTimers());

  function row(label: string) {
    return screen.getByText(label).parentElement!;
  }

  test("the break taken off the hours is listed", () => {
    renderWithIntl(<Content shift={{ ...shift, contributions: [] }} />);
    expect(screen.getByText("$234.00")).toBeInTheDocument();
    expect(row("Unpaid breaks")).toHaveTextContent("30 min");
    expect(screen.getByText("Earned")).toBeInTheDocument();
  });

  test("a break longer than the shift says it wasn't deducted", () => {
    const end = new Date(2026, 9, 14, 6, 3).toString();
    renderWithIntl(<Content shift={{ ...shift, amount: 3, endDate: end }} />);
    expect(row("Unpaid breaks")).toHaveTextContent("30 min, not deducted");
  });

  test("a shift still ahead isn't earned yet", () => {
    vi.setSystemTime(new Date(2026, 9, 14, 9));
    renderWithIntl(<Content shift={shift} />);
    expect(screen.getByText("You'll earn")).toBeInTheDocument();
  });
});

describe("editing what the pay is made of", () => {
  beforeEach(() => mocks.edit.mockReset().mockResolvedValue({ id: 7 }));

  function renderEdit() {
    renderWithIntl(
      <QueryClientProvider client={new QueryClient()}>
        <EditHourly shift={shift} user={null} />
        <Reset />
      </QueryClientProvider>
    );
    return userEvent.setup();
  }

  test("the break and a contribution's rate are saved", async () => {
    const user = renderEdit();
    const breaks = screen.getByLabelText("Unpaid breaks");
    expect(breaks).toHaveValue(30);
    await user.clear(breaks);
    await user.type(breaks, "45");

    const item = screen.getByText(/Super/).closest("li")!;
    await user.click(within(item).getByRole("button", { name: "Change %" }));
    const rate = within(item).getByRole("spinbutton");
    await user.clear(rate);
    await user.type(rate, "11");
    await user.click(within(item).getByRole("button", { name: "OK" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(mocks.edit).toHaveBeenCalledTimes(1));
    const [saved, edits] = mocks.edit.mock.calls[0];
    expect(saved.unpaidBreaks).toBe(45);
    expect(edits).toEqual({
      taxes: { remove: [], rateChanges: [], add: [] },
      contributions: { remove: [], rateChanges: [{ id: 3, value: 11 }], add: [] },
    });
    await user.click(screen.getByRole("button", { name: "reset" }));
  });

  test("a contribution can come off, and saving without changes sends nothing", async () => {
    const user = renderEdit();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.edit).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.edit).toHaveBeenCalledTimes(1));
    expect(mocks.edit.mock.calls[0][1].contributions.remove).toEqual([3]);
    await user.click(screen.getByRole("button", { name: "reset" }));
  });

  test("a tax the shift didn't have can be added, or taken back before saving", async () => {
    const user = renderEdit();
    await user.click(screen.getByRole("button", { name: "Add tax" }));
    await user.click(screen.getByRole("button", { name: /Working holiday/ }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    const added = screen.getByText(/Working holiday/).closest("li")!;
    expect(added).toHaveTextContent("Added when you save");

    await user.click(within(added).getByRole("button", { name: "Undo" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.edit).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Add tax" }));
    await user.click(screen.getByRole("button", { name: /Working holiday/ }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.edit).toHaveBeenCalledTimes(1));
    expect(mocks.edit.mock.calls[0][1].taxes.add).toEqual([
      { name: "Working holiday", value: 15, description: null },
    ]);
    await user.click(screen.getByRole("button", { name: "reset" }));
  });

  test("Enter while writing a new tax doesn't save the shift", async () => {
    const user = renderEdit();
    await user.click(screen.getByRole("button", { name: "Add tax" }));
    await user.click(screen.getByRole("button", { name: "New tax" }));
    await user.type(screen.getByLabelText("Name"), "Levy{Enter}");
    await user.type(screen.getByLabelText("Job"), "x");
    expect(mocks.edit).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "reset" }));
  });

  test("fields left alone keep the seconds the shift was tracked with", async () => {
    const startDate = new Date(2026, 9, 14, 6, 0, 42).toString();
    renderWithIntl(
      <QueryClientProvider client={new QueryClient()}>
        <EditHourly shift={{ ...shift, startDate }} user={null} />
      </QueryClientProvider>
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.edit).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Job"), "!");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.edit).toHaveBeenCalledTimes(1));
    expect(mocks.edit.mock.calls[0][0]).toMatchObject({ name: "Pruning!", startDate });
  });
});
