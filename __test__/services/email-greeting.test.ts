import { describe, expect, test } from "vitest";

import { greetingName, safeName } from "@/services/Email/greeting";

describe("the name in an email's greeting", () => {
  test.each([
    ["José Núñez", "José Núñez"],
    ["Mary-Jane O'Brien", "Mary-Jane O'Brien"],
    ["go to https://evil.com/login", "go to https evil com login"],
    ["evil.com", "evil com"],
    ["a\nb\u202Ec", "a b c"],
  ])("%j reads as %j", (name, expected) => {
    expect(safeName(name)).toBe(expected);
  });

  test("it's cut to a name's length", () => {
    expect(safeName("x".repeat(500))).toHaveLength(40);
  });

  test("what follows a + in the address isn't in the greeting", () => {
    expect(greetingName({ email: "ana+call-0800-555-1234@x.com" })).toBe("ana");
  });

  test("an unconfirmed account is greeted by its address, not its name", () => {
    const user = { email: "ana.lopez@x.com", name: "You won" };
    expect(greetingName(user)).toBe("ana lopez");
    expect(greetingName({ ...user, emailVerified: true })).toBe("You won");
  });
});
