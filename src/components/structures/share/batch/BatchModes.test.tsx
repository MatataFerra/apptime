import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";

import BatchModes from "@/components/structures/share/batch/BatchModes";

import { renderWithIntl } from "#/__test__/utils/intl";

function open() {
  return renderWithIntl(
    <BatchModes single={<p>one</p>} batch={<p>many</p>} draftKey="draft" tabKey="tab" />
  );
}

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

function leaveDraft() {
  const { unmount } = open();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Several days" }));
  sessionStorage.setItem("draft", JSON.stringify({ schedule: {} }));
  unmount();
}

test("comes back to Several days when a draft was left there", () => {
  leaveDraft();
  open();
  expect(screen.getByText("many")).toBeInTheDocument();
});

test("starts on One shift with no draft, or when a shift is being repeated", () => {
  const { unmount } = open();
  expect(screen.queryByText("many")).toBeNull();
  unmount();

  leaveDraft();
  window.history.replaceState(null, "", "/?repeat=4");
  open();
  expect(screen.queryByText("many")).toBeNull();
});
