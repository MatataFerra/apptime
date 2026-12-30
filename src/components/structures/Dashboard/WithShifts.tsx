"use client";

import type { ReactNode } from "react";

import useNoShifts from "@/hooks/useNoShifts";

/** Parts of the Panel that need shifts; with none saved, `fallback` (nothing by default). */
function WithShifts({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return useNoShifts() ? fallback : children;
}

export default WithShifts;
