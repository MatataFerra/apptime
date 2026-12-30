import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signUp: vi.fn(), toast: vi.fn() }));

vi.mock("@/utils/auth/client", () => ({ authClient: { signUp: { email: mocks.signUp } } }));
vi.mock("@/services/Toast", () => ({ default: mocks.toast }));
vi.mock("@/i18n/navigation", () => ({
  getPathname: () => "/",
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import RegisterForm from "@/components/structures/Register/Form";

import PasswordValidProvider from "@/providers/PasswordValidProvider";

import { useSignInEmail } from "@/store/useSignInEmail";
import { renderWithIntl } from "#/__test__/utils/intl";

async function signUp(email = "ana@example.com") {
  const user = userEvent.setup();
  const { container } = renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <PasswordValidProvider>
        <RegisterForm />
      </PasswordValidProvider>
    </QueryClientProvider>
  );
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), "Secreto1!");
  // The submit button lives in the page's footer.
  function submit() {
    fireEvent.submit(container.querySelector("form")!);
  }
  submit();
  return submit;
}

describe("sign-up errors stay in the form", () => {
  beforeEach(() => {
    mocks.signUp.mockReset();
    mocks.toast.mockReset();
  });

  test.each([
    [
      "no connection",
      () => mocks.signUp.mockRejectedValue(new TypeError("Failed to fetch")),
      /couldn't connect/,
    ],
    [
      "too many attempts",
      () => mocks.signUp.mockResolvedValue({ error: { status: 429 } }),
      /Too many attempts/,
    ],
    [
      "a server error",
      () => mocks.signUp.mockResolvedValue({ error: { status: 500 } }),
      /Something went wrong/,
    ],
  ])("%s", async (_case, fail, message) => {
    fail();
    await signUp();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Email")).toHaveValue("ana@example.com");
  });

  test("with the phone offline it answers too, and the error goes on the next try", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    mocks.signUp.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const submit = await signUp();
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    mocks.signUp.mockReturnValue(new Promise(() => {}));
    submit();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    vi.restoreAllMocks();
  });

  test("an email that has an account stays said, and goes along to Log in", async () => {
    mocks.signUp.mockResolvedValue({ error: { status: 422, code: "USER_ALREADY_EXISTS" } });
    await signUp();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This email already has an account.");
    expect(within(alert).getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(useSignInEmail.getState().email).toBe("ana@example.com");
  });

  test("an email that isn't one is said under the field, in the app's words", async () => {
    await signUp("ana@");
    expect(await screen.findByText("Email is not valid")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInvalid();
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
});
