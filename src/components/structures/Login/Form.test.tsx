import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signIn: vi.fn(), params: "" }));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(mocks.params) }));
vi.mock("@/utils/auth/client", () => ({ authClient: { signIn: { email: mocks.signIn } } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import FormLogin from "@/components/structures/Login/Form";

import { useSignInEmail } from "@/store/useSignInEmail";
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

  test("an email that isn't one never reaches the server", async () => {
    useSignInEmail.setState({ email: "ana@" });
    const { container } = renderWithIntl(<FormLogin />);
    // It starts with the email that came from Sign up.
    expect(screen.getByLabelText("Email")).toHaveValue("ana@");
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByText("Email is not valid")).toBeInTheDocument();
    expect(mocks.signIn).not.toHaveBeenCalled();
    useSignInEmail.setState({ email: "" });
  });
});

describe("coming from the confirmation link", () => {
  test.each([
    ["email=verified&redirect=/en/settings", true],
    ["email=verified&error=TOKEN_EXPIRED", false],
    ["", false],
  ])("%j says it's confirmed: %s", (params, shown) => {
    mocks.params = params;
    renderWithIntl(<FormLogin />);
    expect(!!screen.queryByText(/Email confirmed/)).toBe(shown);
    mocks.params = "";
  });

  test("an email change opened signed out asks to log in and open it again", () => {
    mocks.params = "email=updated&error=SIGN_IN_FIRST&redirect=/en/settings";
    renderWithIntl(<FormLogin />);
    expect(screen.getByText(/open the link again/)).toBeInTheDocument();
    mocks.params = "";
  });
});
