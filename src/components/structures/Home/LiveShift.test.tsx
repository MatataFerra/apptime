import { screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

const running = { id: 3, startDate: "", isClosed: false, hourValue: 10, name: "Packing" };

vi.mock("@/hooks/useFinishShift", () => ({
  default: () => ({ finish: vi.fn(), discard: vi.fn(), finishing: false }),
}));
vi.mock("@/hooks/useHourlyShifts", () => ({ default: () => ({ data: [running] }) }));
vi.mock("@/hooks/useMoney", () => ({ default: () => (value: number) => `$${value}` }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import LiveShift from "@/components/structures/Home/LiveShift";

import { renderWithIntl } from "#/__test__/utils/intl";

beforeEach(() => {
  running.startDate = new Date(Date.now() - 3 * 3600_000).toString();
});

test("a normal shift can be finished from Home", () => {
  renderWithIntl(<LiveShift />);
  expect(screen.getByRole("button", { name: "Finish shift" })).toBeInTheDocument();
  expect(screen.queryByText(/Did you forget/)).toBeNull();
});

test("one running for over a day goes to Track to set the time", () => {
  running.startDate = new Date(Date.now() - 24 * 3600_000).toString();
  renderWithIntl(<LiveShift />);
  expect(screen.getByRole("status")).toHaveTextContent("Did you forget to finish it?");
  expect(screen.getByRole("link", { name: "Set when you finished" })).toHaveAttribute(
    "href",
    "/track"
  );
  expect(screen.queryByRole("button", { name: "Finish shift" })).toBeNull();
});
