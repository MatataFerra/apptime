import { fireEvent, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ currency: "AUD" }));
vi.mock("@/hooks/useMoney", () => ({ useCurrency: () => mocks.currency }));
vi.mock("@/hooks/useSalaryItems", () => ({ default: () => ({ data: null, isLoading: false }) }));

import { ContributionPicker } from "@/components/structures/SalaryItems/TaxPicker";

import { renderWithIntl } from "#/__test__/utils/intl";

const store = { salaryElement: [], add: vi.fn(), remove: vi.fn() };

test("offers the user's country first and the rest on request", () => {
  mocks.currency = "AUD";
  renderWithIntl(<ContributionPicker store={store} />);
  expect(screen.getByRole("button", { name: /Casual loading/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /NZ/ })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Other countries (5)" }));
  expect(screen.getByRole("button", { name: /NZ/ })).toBeInTheDocument();
});

test("with no preset for the currency, only the way to see them", () => {
  mocks.currency = "USD";
  renderWithIntl(<ContributionPicker store={store} />);
  expect(screen.queryByRole("button", { name: /Casual loading/ })).toBeNull();
  expect(screen.getByRole("button", { name: "See options (6)" })).toBeInTheDocument();
});
