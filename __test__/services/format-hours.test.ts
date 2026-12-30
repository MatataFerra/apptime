import { describe, expect, test } from "vitest";

import { formatHours } from "@/services/Summary";

describe("formatHours", () => {
  test("decimals follow the language", () => {
    expect(formatHours(510, "en")).toBe("8.5h");
    expect(formatHours(510, "es")).toBe("8,5h");
    expect(formatHours(480, "es")).toBe("8h");
  });

  test("one decimal unless asked for more", () => {
    expect(formatHours(495, "es")).toBe("8,3h");
    expect(formatHours(495, "es", 2)).toBe("8,25h");
  });
});
