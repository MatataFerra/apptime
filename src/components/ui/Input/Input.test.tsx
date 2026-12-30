import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Input from "@/components/ui/Input";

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
});
