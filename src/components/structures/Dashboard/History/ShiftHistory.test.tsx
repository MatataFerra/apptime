import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { HourlyType, ProductionType } from "@/types";

const mocks = vi.hoisted(() => ({
  edit: vi.fn(),
  remove: vi.fn(),
  hourly: [] as unknown[],
  production: [] as unknown[],
  search: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock("@/services/Toast", () => ({ default: vi.fn() }));
vi.mock("@/server-actions/edit-shifts-batch", () => ({ default: mocks.edit }));
vi.mock("@/server-actions/delete-shifts-batch", () => ({ default: mocks.remove }));
vi.mock("@/hooks/useHourlyShifts", () => ({
  default: () => ({ data: mocks.hourly, isLoading: false }),
}));
vi.mock("@/hooks/useProductionShifts", () => ({
  default: () => ({ data: mocks.production, isLoading: false }),
}));
vi.mock("@/hooks/useDashboard", () => ({ default: () => ({ isDateFiltered: false }) }));
vi.mock("@/hooks/useEmployers", () => {
  const all = [
    { id: 1, name: "Berry Farm", archived: false },
    { id: 2, name: "Kiwi Packhouse", archived: false },
  ];
  return {
    default: () => ({ employers: all, byId: new Map(all.map((e) => [e.id, e])), isLoading: false }),
  };
});
vi.mock("@/hooks/useMoney", () => ({
  default: () => (value: number) => `$${value.toFixed(2)}`,
  useCurrency: () => "AUD",
}));
vi.mock("@/components/structures/Dashboard/Table/Dialog/Dialog", () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/structures/Dashboard/Table/Dialog/Content", () => ({ default: () => null }));
// vaul needs layout APIs jsdom lacks: a plain container is enough here.
// The quick "new employer" form: creating one hands back Kiwi Packhouse.
vi.mock("@/components/structures/ShiftForms/NewEmployer", () => ({
  default: ({ onCreated }: { onCreated: (employer: { id: number }) => void }) => (
    <button type="button" onClick={() => onCreated({ id: 2 })}>
      create it
    </button>
  ),
}));
vi.mock("@/components/ui/Drawer", () => {
  function Pass({ children }: { children?: React.ReactNode }) {
    return <div>{children}</div>;
  }
  return {
    Drawer: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
      open ? <div role="dialog">{children}</div> : null,
    DrawerContent: Pass,
    DrawerHeader: Pass,
    DrawerFooter: Pass,
    DrawerTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
    DrawerDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  };
});

import ShiftHistory from "@/components/structures/Dashboard/History/ShiftHistory";

import { useDashHourlyStore } from "@/store/useDashHourlyStore";
import { useDashProductionStore } from "@/store/useDashProductionStore";
import { useHistorySelection } from "@/store/useHistorySelection";
import { renderWithIntl } from "#/__test__/utils/intl";

function hourly(id: number, day: number, employerId: number | null): HourlyType {
  const start = new Date(2026, 9, day, 8);
  return {
    id,
    name: "Picking",
    startDate: start.toString(),
    endDate: new Date(start.valueOf() + 8 * 3600e3).toString(),
    amount: 480,
    isPublicHoliday: false,
    publicHolidayWorked: false,
    isClosed: true,
    notes: null,
    hourValue: 24,
    unpaidBreaks: 0,
    shiftId: 1,
    currency: null,
    source: null,
    employerId,
    taxes: [],
  } as unknown as HourlyType;
}

function production(id: number, day: number, employerId: number | null): ProductionType {
  const start = new Date(2026, 9, day, 8);
  return {
    id,
    name: "Packing",
    startDate: start.toString(),
    endDate: new Date(start.valueOf() + 3600e3).toString(),
    amount: 60,
    isPublicHoliday: false,
    publicHolidayWorked: false,
    isClosed: true,
    notes: null,
    itemValue: 0.5,
    itemQuantity: 100,
    shiftId: 1,
    currency: null,
    employerId,
    taxes: [],
  } as unknown as ProductionType;
}

async function pickEmployer(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByTestId("history-employer-filter"));
  await user.click(
    within(screen.getByRole("listbox")).getByRole("option", { name: new RegExp(name) })
  );
}

function renderHistory() {
  return renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <ShiftHistory />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  mocks.edit.mockReset().mockResolvedValue({ hourly: 1, production: 1 });
  mocks.remove.mockReset().mockResolvedValue({ hourly: 1, production: 0 });
  mocks.hourly = [hourly(1, 20, 1), hourly(2, 16, 2), hourly(3, 14, null)];
  mocks.production = [production(1, 17, 1)];
  useDashHourlyStore.setState({ hourly: null, initialHourlies: null });
  useDashProductionStore.setState({ productions: null, initialProductions: null });
  useHistorySelection.getState().stop();
});

describe("Dashboard history", () => {
  test("filters by employer and names it on each row", async () => {
    const user = userEvent.setup();
    renderHistory();

    expect(screen.getAllByTestId("history-row")).toHaveLength(4);
    expect(
      screen
        .getAllByTestId("history-row")
        .filter((r) => /Berry Farm · (8h|100 pieces)/.test(r.textContent ?? ""))
    ).toHaveLength(2);

    await pickEmployer(user, "Berry Farm");
    expect(screen.getAllByTestId("history-row")).toHaveLength(2);

    await pickEmployer(user, "No employer");
    expect(screen.getAllByTestId("history-row")).toHaveLength(1);
  });

  test("a shift still ahead is marked and kept out of the month's total", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 18));
    renderHistory();

    // Hourly 16 and 14 (8h × 24) and 100 pieces on the 17th; the 20th is ahead.
    const month = screen.getByRole("region", { name: "October 2026" });
    expect(within(month).getByText("$434.00")).toBeInTheDocument();
    expect(within(month).getByText("1 planned · $192.00")).toBeInTheDocument();
    expect(within(month).getAllByText("Planned")).toHaveLength(1);
    vi.useRealTimers();
  });

  test("selects a month, edits the selection and leaves selection mode", async () => {
    const user = userEvent.setup();
    renderHistory();
    await pickEmployer(user, "Berry Farm");
    act(() => useHistorySelection.getState().start());
    await user.click(screen.getByRole("checkbox", { name: /Select October 2026/ }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit 2" }));
    const drawer = screen.getByRole("dialog");

    // Filtered by employer: the drawer shows it, not "Mixed".
    const employer = within(drawer).getByRole("button", { name: "Employer: Berry Farm" });
    await user.click(employer);
    // The options float in a menu outside the drawer.
    await user.click(screen.getByRole("option", { name: /Kiwi Packhouse/ }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // Both hourly shifts in the selection share a rate: it's there to edit.
    const rate = within(drawer).getByLabelText("Hourly rate") as HTMLInputElement;
    expect(rate.value).toBe("24");
    await user.clear(rate);
    await user.type(rate, "26");
    await user.click(within(drawer).getByRole("button", { name: "Save 2 shifts" }));

    expect(mocks.edit).toHaveBeenCalledWith({
      ids: { hourly: [1], production: [1] },
      changes: { employerId: 2, hourValue: 26 },
    });
    await vi.waitFor(() => expect(useHistorySelection.getState().active).toBe(false));
  });

  test("shows Mixed where the shifts differ, and one field open at a time", async () => {
    const user = userEvent.setup();
    renderHistory();
    act(() => useHistorySelection.getState().start());
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Edit 4" }));
    const drawer = screen.getByRole("dialog");

    expect(within(drawer).getByRole("button", { name: "Employer: Mixed" })).toBeInTheDocument();

    await user.click(within(drawer).getByRole("button", { name: /^Paid in:/ }));
    expect(screen.getByRole("listbox", { name: "Paid in" })).toBeInTheDocument();
    // Escape closes the menu, not the drawer.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(within(drawer).getByRole("button", { name: "Employer: Mixed" }));
    expect(screen.getAllByRole("listbox")).toHaveLength(1);
    expect(screen.getByRole("listbox", { name: "Employer" })).toBeInTheDocument();
  });

  test("keeps the filters while selecting, and the selection across filter changes", async () => {
    const user = userEvent.setup();
    renderHistory();
    act(() => useHistorySelection.getState().start());

    await pickEmployer(user, "Berry Farm");
    await user.click(screen.getAllByTestId("history-row")[0]);
    await pickEmployer(user, "Kiwi Packhouse");
    await user.click(screen.getAllByTestId("history-row")[0]);

    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.getByText("1 hidden by the filters")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete 2" }));
    expect(mocks.remove).toHaveBeenCalledWith({ ids: { hourly: [1, 2], production: [] } });
  });

  test("an untouched form saves nothing", async () => {
    const user = userEvent.setup();
    renderHistory();
    act(() => useHistorySelection.getState().start());

    await user.click(screen.getAllByTestId("history-row")[0]);
    await user.click(screen.getByRole("button", { name: "Edit 1" }));
    await user.click(screen.getByRole("button", { name: "Save 1 shift" }));

    expect(screen.getByRole("alert")).toHaveTextContent("You didn't change anything.");
    expect(mocks.edit).not.toHaveBeenCalled();
  });

  test("deletes after confirming", async () => {
    const user = userEvent.setup();
    renderHistory();
    act(() => useHistorySelection.getState().start());

    await user.click(screen.getAllByTestId("history-row")[0]);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(mocks.remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete 1" }));
    expect(mocks.remove).toHaveBeenCalledWith({ ids: { hourly: [1], production: [] } });
  });

  test("shifts without an employer get a link to add one from the drawer", async () => {
    const user = userEvent.setup();
    renderHistory();
    await pickEmployer(user, "No employer");
    act(() => useHistorySelection.getState().start());
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Edit 1" }));
    const drawer = screen.getByRole("dialog");

    await user.click(
      within(drawer).getByRole("button", { name: "Add an employer for this shift" })
    );
    await user.click(within(drawer).getByRole("button", { name: "create it" }));

    // The new one is picked, and saving sends it.
    expect(
      within(drawer).getByRole("button", { name: "Employer: Kiwi Packhouse" })
    ).toBeInTheDocument();
    expect(within(drawer).queryByRole("button", { name: /Add an employer/ })).toBeNull();
    await user.click(within(drawer).getByRole("button", { name: "Save 1 shift" }));
    expect(mocks.edit).toHaveBeenCalledWith({
      ids: { hourly: [3], production: [] },
      changes: { employerId: 2 },
    });
  });

  test("the employer menu offers a new one too", async () => {
    const user = userEvent.setup();
    renderHistory();
    act(() => useHistorySelection.getState().start());
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Edit 4" }));
    const drawer = screen.getByRole("dialog");

    // Some have one: no link, but the menu has "New employer…".
    expect(within(drawer).queryByRole("button", { name: /Add an employer/ })).toBeNull();
    await user.click(within(drawer).getByRole("button", { name: "Employer: Mixed" }));
    await user.click(screen.getByRole("option", { name: "New employer…" }));
    expect(within(drawer).getByRole("button", { name: "create it" })).toBeInTheDocument();
  });

  describe("long press", () => {
    function press(row: HTMLElement, ms: number, move = 0) {
      vi.useFakeTimers();
      fireEvent.pointerDown(row, { button: 0, clientX: 10, clientY: 10 });
      if (move) fireEvent.pointerMove(row, { clientX: 10, clientY: 10 + move });
      act(() => vi.advanceTimersByTime(ms));
      fireEvent.pointerUp(row);
      vi.useRealTimers();
    }

    test("holding a row starts selecting with it checked", () => {
      renderHistory();
      const [first] = screen.getAllByTestId("history-row");
      press(first, 600);

      expect(useHistorySelection.getState().active).toBe(true);
      expect(screen.getByText("1 selected")).toBeInTheDocument();
      // The click the browser sends after lifting the finger doesn't uncheck it.
      fireEvent.click(screen.getAllByTestId("history-row")[0]);
      expect(screen.getAllByTestId("history-row")[0]).toHaveAttribute("aria-checked", "true");
    });

    test("from the visa report: only shifts without employer, ready to select", () => {
      mocks.search = "employer=none";
      renderHistory();
      mocks.search = "";
      expect(useHistorySelection.getState().active).toBe(true);
      const none = [...mocks.hourly, ...mocks.production].filter(
        (shift) => (shift as HourlyType).employerId === null
      );
      expect(none.length).toBeGreaterThan(0);
      expect(screen.getAllByTestId("history-row")).toHaveLength(none.length);
    });

    test("a short tap or a scroll doesn't", () => {
      renderHistory();
      press(screen.getAllByTestId("history-row")[0], 200);
      expect(useHistorySelection.getState().active).toBe(false);

      press(screen.getAllByTestId("history-row")[0], 600, 30);
      expect(useHistorySelection.getState().active).toBe(false);
    });
  });
});
