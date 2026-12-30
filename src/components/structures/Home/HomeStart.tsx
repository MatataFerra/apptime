"use client";

import type { ReactNode } from "react";

import dynamic from "next/dynamic";

import useHourlyShifts from "@/hooks/useHourlyShifts";
import useHydrated from "@/hooks/useHydrated";
import useProductionShifts from "@/hooks/useProductionShifts";

const FirstShift = dynamic(() => import("@/components/structures/Home/FirstShift"), {
  ssr: false,
});

/**
 * The week and the ways to log work, or a first step for someone who has
 * no shifts yet instead of a week of zeros. Only once both lists are in:
 * signed out, loading or offline, the
 * usual Home shows. Never while hydrating, since the server sent the week.
 */
function HomeStart({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const { data: hourly } = useHourlyShifts();
  const { data: production } = useProductionShifts();
  const noShifts = hydrated && hourly?.length === 0 && production?.length === 0;

  if (noShifts) return <FirstShift />;
  return <div className="flex flex-col gap-6">{children}</div>;
}

export default HomeStart;
