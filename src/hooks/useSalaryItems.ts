import type { SalaryItems } from "@/types";

export type { SalaryItems };
import { useQuery } from "@tanstack/react-query";

import ApiSalaryItems from "@/services/Api/Salary";

import { useAuthSession } from "@/providers/Session";

type Response = {
  response: boolean;
  message: string;
  salaryItems: SalaryItems;
};

function useSalaryItems() {
  // The calculator (Incomes) is open to anyone: signed out there's nothing to fetch.
  const { isSignedIn } = useAuthSession();

  const { data, isLoading } = useQuery<Response>({
    queryKey: ["salary"],
    queryFn: ApiSalaryItems.getAll.bind(ApiSalaryItems),
    enabled: isSignedIn,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return {
    data,
    isLoading,
  };
}

export default useSalaryItems;
