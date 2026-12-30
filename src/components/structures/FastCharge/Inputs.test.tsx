import type { ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn(), toast: vi.fn() }));

vi.mock("@/services/Toast", () => ({ default: mocks.toast }));
vi.mock("@/server-actions/hourly-job", () => ({ default: mocks.create }));
vi.mock("@/hooks/useUser", () => ({ default: () => ({ data: { config: {} } }) }));
vi.mock("@/hooks/useHourlyShifts", () => ({ default: () => ({ data: [] }) }));
vi.mock("@/hooks/useProductionShifts", () => ({ default: () => ({ data: [] }) }));
vi.mock("@/hooks/useDefaultEmployer", () => ({ default: () => undefined }));
vi.mock("@/hooks/useGetUniqueSalaryItems", () => ({
  default: () => ({ uniqueTaxes: [], uniqueContributions: [] }),
}));
vi.mock("@/components/structures/FastCharge/useRepeatPrefill", () => ({
  default: () => undefined,
}));
vi.mock("@/components/structures/ShiftForms/EmployerSelect", () => ({ default: () => null }));
vi.mock("@/components/structures/ShiftForms/CurrencySelect", () => ({ default: () => null }));

import Inputs from "@/components/structures/FastCharge/Inputs";
import Submit from "@/components/structures/FastCharge/Submit";

import { useFastChargeStore } from "@/store/useFastChargeStore";
import { renderWithIntl } from "#/__test__/utils/intl";

function Form({ children }: { children: ReactNode }) {
  const form = useForm({ defaultValues: { name: "Pruning", "hour-value": "30" } });
  return <FormProvider {...form}>{children}</FormProvider>;
}

function Empty({ children }: { children: ReactNode }) {
  return <FormProvider {...useForm()}>{children}</FormProvider>;
}

function renderForm(ui: ReactNode) {
  renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <Empty>{ui}</Empty>
    </QueryClientProvider>
  );
}

function submit() {
  const { container } = renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <Form>
        <Inputs />
      </Form>
    </QueryClientProvider>
  );
  fireEvent.submit(container.querySelector("form")!);
}

describe("saving a Fast charge that fails", () => {
  beforeEach(() => {
    mocks.toast.mockClear();
    mocks.create.mockReset();
    useFastChargeStore.getState().setValues({
      name: "Pruning",
      startDate: "2026-10-26",
      startTime: "08:00",
      finishDate: "2026-10-26",
      finishTime: "16:00",
      hourValue: "30",
    });
  });

  test.each([
    ["the server refuses", () => mocks.create.mockResolvedValue(null)],
    [
      "there's no connection",
      () => mocks.create.mockRejectedValue(new TypeError("Failed to fetch")),
    ],
  ])("says so and keeps what was typed when %s", async (_case, fail) => {
    fail();
    submit();
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenLastCalledWith(expect.objectContaining({ type: "error" }))
    );
    expect(screen.getByLabelText("Name of your job")).toHaveValue("Pruning");
    expect(useFastChargeStore.getState().values.startDate).toBe("2026-10-26");
  });
});

describe("the draft", () => {
  test("comes back when the form opens again, and can be thrown away", async () => {
    useFastChargeStore.getState().setValues({ name: "Thinning" });
    renderForm(<Inputs />);
    expect(screen.getByLabelText("Name of your job")).toHaveValue("Thinning");

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    await waitFor(() => expect(screen.getByLabelText("Name of your job")).toHaveValue(""));
    expect(useFastChargeStore.getState().values.name).toBe("");
    expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
  });

  test("isn't announced on an empty form", () => {
    useFastChargeStore.getState().reset();
    renderForm(<Inputs />);
    expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
  });
});

test("reviewing with fields missing marks them and goes to the first one", async () => {
  useFastChargeStore.getState().reset();
  renderForm(
    <>
      <Inputs />
      <Submit />
    </>
  );
  fireEvent.click(screen.getByRole("button", { name: "Review shift" }));
  expect((await screen.findAllByText("This field is required")).length).toBeGreaterThan(1);
  expect(screen.getByLabelText("Start")).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
});
