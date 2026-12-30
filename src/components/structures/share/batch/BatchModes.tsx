"use client";

import { type ReactNode, useState } from "react";

import { useTranslations } from "next-intl";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";

import useHydrated from "@/hooks/useHydrated";

import { readBatchDraft } from "./batchDraft";

type Props = {
  single: ReactNode;
  batch: ReactNode;
  /** Where the several-days form keeps its draft. */
  draftKey: string;
  /** Where the open tab is kept, so a reload comes back to it. */
  tabKey: string;
};

/** Several days, if that's where a draft was left. "?repeat=" always fills the single form. */
function firstTab(draftKey: string, tabKey: string) {
  if (new URLSearchParams(window.location.search).has("repeat")) return "single";
  const left = sessionStorage.getItem(tabKey) === "batch" && readBatchDraft(draftKey);
  return left ? "batch" : "single";
}

/** One shift, or the same shift over several days. */
function BatchModes({ single, batch, draftKey, tabKey }: Props) {
  const t = useTranslations("shift.batch");
  const hydrated = useHydrated();
  /** null until the browser says where the user was. */
  const [tab, setTab] = useState<string | null>(null);
  if (hydrated && tab === null) setTab(firstTab(draftKey, tabKey));

  function onTabChange(next: string) {
    setTab(next);
    sessionStorage.setItem(tabKey, next);
  }

  return (
    <Tabs value={tab ?? "single"} onValueChange={onTabChange} className="w-full">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="single">{t("mode_single")}</TabsTrigger>
        <TabsTrigger value="batch">{t("mode_batch")}</TabsTrigger>
      </TabsList>
      {/* Kept mounted: switching tabs doesn't lose what was typed. */}
      <TabsContent value="single" forceMount className="data-[state=inactive]:hidden">
        {single}
      </TabsContent>
      {/* Mounted when opened; it comes back from its draft. */}
      <TabsContent value="batch" className="mt-4">
        {batch}
      </TabsContent>
    </Tabs>
  );
}

export default BatchModes;
