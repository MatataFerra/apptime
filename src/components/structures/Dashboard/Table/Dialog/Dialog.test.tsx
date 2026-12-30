import type { Hourly } from "@prisma/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ toast: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/services/Toast", () => ({ default: mocks.toast }));
vi.mock("@/hooks/useDashboard", () => ({ default: () => ({ user: null }) }));
vi.mock("@/components/structures/Dashboard/Table/Dialog/Edit", () => ({ default: () => null }));

import TableDialog from "@/components/structures/Dashboard/Table/Dialog/Dialog";

import { renderWithIntl } from "#/__test__/utils/intl";

const shift = {
  id: 7,
  name: "Picking",
  startDate: new Date(2026, 9, 26, 8).toString(),
} as unknown as Hourly;

const fetchMock = vi.fn();
const remove = vi.fn();

async function confirmDelete() {
  const user = userEvent.setup();
  renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <TableDialog title="Shift" shift={shift} type="hourly" content={null} delete={remove}>
        <button type="button">open</button>
      </TableDialog>
    </QueryClientProvider>
  );
  await user.click(screen.getByRole("button", { name: "open" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  await user.click(within(dialog).getByRole("button", { name: "Delete shift" }));
}

function toastTypes() {
  return mocks.toast.mock.calls.map(([options]) => options.type);
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  mocks.toast.mockClear();
  remove.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("deleting a shift", () => {
  test("takes it off the list once the server confirms", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ response: true }) });
    await confirmDelete();
    await waitFor(() => expect(remove).toHaveBeenCalledWith(7));
    expect(toastTypes()).toEqual(["success"]);
  });

  test.each([
    [
      "the server refuses",
      () => fetchMock.mockResolvedValue({ json: async () => ({ response: false }) }),
    ],
    ["there's no connection", () => fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("says it failed and keeps the shift when %s", async (_case, fail) => {
    fail();
    await confirmDelete();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't delete the shift");
    expect(toastTypes()).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
    // Still there to try again.
    expect(screen.getByRole("button", { name: "Delete shift" })).toBeEnabled();
  });

  test("tells in a toast when the dialog was closed meanwhile", async () => {
    const request = Promise.withResolvers<never>();
    fetchMock.mockReturnValue(request.promise);
    await confirmDelete();
    await userEvent.keyboard("{Escape}");
    request.reject(new TypeError("Failed to fetch"));
    await waitFor(() => expect(toastTypes()).toEqual(["error"]));
    expect(remove).not.toHaveBeenCalled();
  });
});
