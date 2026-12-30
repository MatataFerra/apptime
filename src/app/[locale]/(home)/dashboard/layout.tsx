import type { ReactNode } from "react";

import WithShifts from "@/components/structures/Dashboard/WithShifts";

type Props = {
  children: ReactNode;
  table: ReactNode;
  charts: ReactNode;
};

export default function Layout({ children, table, charts }: Props) {
  return (
    <div className="flex flex-col gap-8">
      {children}
      <WithShifts>
        {charts}
        {table}
      </WithShifts>
    </div>
  );
}
