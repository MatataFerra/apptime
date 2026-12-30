"use client";

import type { ReactNode } from "react";

import dynamic from "next/dynamic";

import { BatchSkeleton } from "@/components/structures/FastCharge/Skeletons";
import BatchModes from "@/components/structures/share/batch/BatchModes";

import { DRAFT_KEYS } from "@/store/draftStorage";

const Batch = dynamic(() => import("@/components/structures/FastCharge/Batch"), {
  ssr: false,
  loading: () => <BatchSkeleton />,
});

/** Fast charge: one shift, or the same shift over several days. */
function Modes({ single }: { single: ReactNode }) {
  return (
    <BatchModes
      single={single}
      batch={<Batch />}
      draftKey={DRAFT_KEYS.FAST_CHARGE_BATCH}
      tabKey={DRAFT_KEYS.FAST_CHARGE_TAB}
    />
  );
}

export default Modes;
