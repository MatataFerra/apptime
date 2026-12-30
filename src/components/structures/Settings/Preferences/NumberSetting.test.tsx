import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

import NumberSetting from "@/components/structures/Settings/Preferences/NumberSetting";

import { usePreferencesDraft } from "@/store/usePreferencesDraft";
import { renderWithIntl } from "#/__test__/utils/intl";

const RANGE = "It has to be a number from 0 to 600.";

function setup(props: Partial<React.ComponentProps<typeof NumberSetting>> = {}) {
  const onSave = vi.fn();
  renderWithIntl(
    <NumberSetting
      setting="unpaidBreaks"
      label="Unpaid breaks"
      hint="Minutes per shift"
      value={30}
      unit="min"
      max={600}
      nullable
      onSave={onSave}
      {...props}
    />
  );
  return { onSave, user: userEvent.setup(), field: screen.getByLabelText("Unpaid breaks") };
}

beforeEach(() => {
  usePreferencesDraft.getState().clear();
});

describe("NumberSetting", () => {
  test("a value out of range stays, says what fits and isn't saved", async () => {
    const { onSave, user, field } = setup();
    await user.clear(field);
    await user.type(field, "700");
    expect(screen.queryByText(RANGE)).toBeNull();
    await user.tab();

    expect(field).toHaveValue(700);
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(RANGE);
    expect(onSave).not.toHaveBeenCalled();
    expect(usePreferencesDraft.getState().rejected).toEqual({ unpaidBreaks: "700" });
  });

  test("fixing it saves and clears the error", async () => {
    const { onSave, user, field } = setup();
    await user.clear(field);
    await user.type(field, "700{Enter}");
    await user.clear(field);
    await user.type(field, "60{Enter}");

    expect(onSave).toHaveBeenCalledExactlyOnceWith(60);
    expect(screen.queryByText(RANGE)).toBeNull();
    expect(usePreferencesDraft.getState().rejected).toEqual({});
  });

  test("empty means none only where there can be none", async () => {
    const { onSave, user, field } = setup();
    await user.clear(field);
    await user.tab();
    expect(onSave).toHaveBeenCalledExactlyOnceWith(null);
  });

  test("a setting that needs a value doesn't take an empty one", async () => {
    const { onSave, user, field } = setup({ nullable: false });
    await user.clear(field);
    await user.tab();
    expect(screen.getByText(RANGE)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});
