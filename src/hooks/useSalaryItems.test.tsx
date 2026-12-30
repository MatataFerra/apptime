import type { ReactNode } from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ApiSalaryItems from "@/services/Api/Salary";

import { SessionProvider } from "@/providers/Session";

import type { ClientSession } from "@/utils/auth/session";
import useSalaryItems from "@/hooks/useSalaryItems";

const SAVED = { response: true, message: "", salaryItems: { taxes: [], contributions: [] } };
const SIGNED_IN = { user: { email: "ana@example.com" } } as unknown as ClientSession;

function render(session: ClientSession) {
  const client = new QueryClient();
  return renderHook(() => useSalaryItems(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <SessionProvider session={session}>{children}</SessionProvider>
      </QueryClientProvider>
    ),
  });
}

describe("useSalaryItems", () => {
  const getAll = vi.spyOn(ApiSalaryItems, "getAll");

  beforeEach(() => {
    getAll.mockReset().mockResolvedValue(SAVED as never);
  });

  test("signed out it asks for nothing, and isn't left loading", () => {
    const { result } = render(null);
    expect(getAll).not.toHaveBeenCalled();
    expect(result.current).toEqual({ data: undefined, isLoading: false });
  });

  test("signed in it brings the saved ones", async () => {
    const { result } = render(SIGNED_IN);
    await waitFor(() => expect(result.current.data).toEqual(SAVED));
    expect(getAll).toHaveBeenCalledOnce();
  });
});
