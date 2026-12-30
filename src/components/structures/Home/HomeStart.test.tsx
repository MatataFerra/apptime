import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hourly: undefined as unknown[] | undefined,
  production: undefined as unknown[] | undefined,
  save: vi.fn(),
}));

vi.mock("@/hooks/useHourlyShifts", () => ({ default: () => ({ data: mocks.hourly }) }));
vi.mock("@/hooks/useProductionShifts", () => ({ default: () => ({ data: mocks.production }) }));
vi.mock("@/hooks/useMoney", () => ({ useCurrency: () => "USD" }));
vi.mock("@/hooks/usePreferences", () => ({ default: () => ({ save: mocks.save }) }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import HomeStart from "@/components/structures/Home/HomeStart";

import { renderWithIntl } from "#/__test__/utils/intl";

beforeEach(() => {
  mocks.hourly = [];
  mocks.production = [];
  mocks.save.mockReset();
});

describe("HomeStart", () => {
  test("with no shifts, the ways to log the first one replace the empty week", async () => {
    renderWithIntl(<HomeStart>the week</HomeStart>);

    expect(await screen.findByText("Log your first shift")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/track",
      "/fast-charge",
      "/production",
    ]);
    expect(screen.queryByText("the week")).toBeNull();
  });

  test("the currency is saved from there", async () => {
    const user = userEvent.setup();
    renderWithIntl(<HomeStart>the week</HomeStart>);

    await user.click(await screen.findByRole("button", { name: /You're paid in: USD/ }));
    await user.click(await screen.findByRole("option", { name: /AUD/ }));
    expect(mocks.save).toHaveBeenCalledWith({ currency: "AUD" });
  });

  test.each([
    ["one shift of either kind", [], [{ id: 1 }]],
    ["lists that didn't load, or signed out", undefined, undefined],
    ["only one list in", [], undefined],
  ])("%s: the usual Home", (_, hourly, production) => {
    mocks.hourly = hourly;
    mocks.production = production;
    renderWithIntl(<HomeStart>the week</HomeStart>);

    expect(screen.getByText("the week")).toBeInTheDocument();
    expect(screen.queryByText("Log your first shift")).toBeNull();
  });
});
