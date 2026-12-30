import useHourlyShifts from "@/hooks/useHourlyShifts";
import useHydrated from "@/hooks/useHydrated";
import useProductionShifts from "@/hooks/useProductionShifts";

/**
 * Whether the user has nothing saved yet. Only once both lists are in:
 * signed out, loading or offline it's false. Never while hydrating, since
 * the server sent the usual page.
 */
function useNoShifts() {
  const hydrated = useHydrated();
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();
  return hydrated && hourly?.length === 0 && production?.length === 0;
}

export default useNoShifts;
