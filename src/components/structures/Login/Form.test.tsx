import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/utils/auth/client", () => ({ authClient: { signIn: { email: mocks.signIn } } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import FormLogin from "@/components/structures/Login/Form";

import { renderWithIntl } from "#/__test__/utils/intl";

const WRONG = "User or password are not valid";

async function signIn() {
  const user = userEvent.setup();
  const { container } = renderWithIntl(<FormLogin />);
  await user.type(screen.getByLabelText("Email"), "ana@example.com");
  await user.type(screen.getByLabelText("Password"), "Secreto1!");
  // The submit button lives in the page's footer.
  fireEvent.submit(container.querySelector("form")!);
}

describe("login errors", () => {
  beforeEach(() => {
    mocks.signIn.mockReset();
  });

  test("wrong credentials", async () => {
    mocks.signIn.mockResolvedValue({ error: { status: 401 } });
    await signIn();
    expect(await screen.findByText(WRONG)).toBeInTheDocument();
  });

  test.each([
    [
      "too many attempts",
      () => mocks.signIn.mockResolvedValue({ error: { status: 429 } }),
      /Too many attempts/,
    ],
    [
      "a server error",
      () => mocks.signIn.mockResolvedValue({ error: { status: 500 } }),
      /Something went wrong/,
    ],
    [
      "no connection",
      () => mocks.signIn.mockRejectedValue(new TypeError("Failed to fetch")),
      /couldn't connect/,
    ],
  ])("%s doesn't blame the password", async (_case, fail, message) => {
    fail();
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText(WRONG)).toBeNull();
  });
});
