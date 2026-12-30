import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import Input from "@/components/ui/Input";

import { renderWithIntl } from "#/__test__/utils/intl";

describe("Input", () => {
  it("ties the error message to the field", () => {
    render(<Input name="rate" label="Rate" isError description="Enter a rate" />);

    const field = screen.getByLabelText("Rate");
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription("Enter a rate");
  });

  it("describes a valid field with its hint, without marking it as invalid", () => {
    render(<Input name="rate" label="Rate" description="Per hour" />);

    const field = screen.getByLabelText("Rate");
    expect(field).toBeValid();
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(field).toHaveAccessibleDescription("Per hour");
  });

  it("points to nothing when there is no message", () => {
    render(<Input name="rate" label="Rate" />);

    expect(screen.getByLabelText("Rate")).not.toHaveAttribute("aria-describedby");
  });

  it("shows a password and hides it again, keeping what was typed", async () => {
    const user = userEvent.setup();
    renderWithIntl(<Input name="password" label="Password" type="password" showPassword />);

    const field = screen.getByLabelText("Password");
    await user.type(field, "Secreto1!");
    expect(field).toHaveAttribute("type", "password");

    const eye = screen.getByRole("button", { name: "Show password" });
    await user.click(eye);
    expect(field).toHaveAttribute("type", "text");
    expect(eye).toHaveAttribute("aria-pressed", "true");

    await user.click(eye);
    expect(field).toHaveAttribute("type", "password");
    expect(field).toHaveValue("Secreto1!");
  });
});
