import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import type { HourlyType } from "@/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/services/Toast", () => ({ default: vi.fn() }));
vi.mock("@/server-actions/edit-shift", () => ({ default: vi.fn() }));
vi.mock("@/hooks/useDashboard", () => ({ default: () => ({ user: null }) }));
vi.mock("@/components/structures/ShiftForms/EmployerSelect", () => ({ default: () => null }));

import TableDialog from "@/components/structures/Dashboard/Table/Dialog/Dialog";

import { useTableStore } from "@/store/useTableStore";
import { renderWithIntl } from "#/__test__/utils/intl";

const shift = {
  id: 7,
  name: "Pruning",
  startDate: new Date(2026, 9, 14, 6).toString(),
  endDate: new Date(2026, 9, 14, 14).toString(),
  hourValue: 31.2,
  unpaidBreaks: 30,
  isPublicHoliday: false,
  publicHolidayWorked: false,
  employerId: null,
  currency: "AUD",
  taxes: [],
  contributions: [],
} as unknown as HourlyType;

beforeEach(() => useTableStore.setState({ step: "info", unsaved: false, leaving: null }));

async function openEdit() {
  const user = userEvent.setup();
  renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <TableDialog title="Shift" shift={shift} type="hourly" content={null} delete={vi.fn()}>
        <button type="button">open</button>
      </TableDialog>
    </QueryClientProvider>
  );
  await user.click(screen.getByRole("button", { name: "open" }));
  await user.click(screen.getByRole("button", { name: "Edit" }));
  return { user, job: screen.getByLabelText("Job") };
}

test("closing without changes just closes", async () => {
  const { user } = await openEdit();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("closing with changes asks, and keeps them if you stay", async () => {
  const { user, job } = await openEdit();
  await user.type(job, " roses");
  await user.keyboard("{Escape}");
  expect(screen.getByRole("alert")).toHaveTextContent("You have unsaved changes");

  await user.click(screen.getByRole("button", { name: "Keep editing" }));
  expect(screen.getByLabelText("Job")).toHaveValue("Pruning roses");
  expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
});

test("Discard closes it, and the next edit starts from the saved shift", async () => {
  const { user, job } = await openEdit();
  await user.type(job, " roses");
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("button", { name: "Discard" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.click(screen.getByRole("button", { name: "open" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Edit" }));
  expect(screen.getByLabelText("Job")).toHaveValue("Pruning");
});

test("undoing a change by hand counts as no change; Back asks like closing does", async () => {
  const { user, job } = await openEdit();
  await user.type(job, "x{Backspace}");
  expect(useTableStore.getState().unsaved).toBe(false);

  await user.type(job, "x");
  await user.click(screen.getByRole("button", { name: "Back" }));
  await user.click(screen.getByRole("button", { name: "Discard" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
});
