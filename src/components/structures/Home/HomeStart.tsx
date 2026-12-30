"use client";

import type { ReactNode } from "react";

import dynamic from "next/dynamic";

import SignedOut from "@/components/structures/Home/SignedOut";

import { useAuthSession } from "@/providers/Session";

import useNoShifts from "@/hooks/useNoShifts";

const FirstShift = dynamic(() => import("@/components/structures/Home/FirstShift"), {
  ssr: false,
});

/**
 * The week and the ways to log work. Someone with no shifts yet gets a
 * first step instead of a week of zeros, and someone signed out, the way in.
 */
function HomeStart({ children }: { children: ReactNode }) {
  const { isSignedIn } = useAuthSession();
  const noShifts = useNoShifts();

  if (!isSignedIn) return <SignedOut />;
  if (noShifts) return <FirstShift />;
  return <div className="flex flex-col gap-6">{children}</div>;
}

export default HomeStart;
