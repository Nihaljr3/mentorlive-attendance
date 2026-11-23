"use client";

// Recharts is large; load it only after the page has shown, so the KPIs and
// table appear first. Charts sit below the fold.
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/states";

function Tall() {
  return <Skeleton className="h-64 w-full" />;
}
function Mid() {
  return <Skeleton className="h-56 w-full" />;
}
function Short() {
  return <Skeleton className="h-48 w-full" />;
}

export const TrendChart = dynamic(() => import("./overview-charts").then((m) => m.TrendChart), { ssr: false, loading: Tall });
export const LateChart = dynamic(() => import("./overview-charts").then((m) => m.LateChart), { ssr: false, loading: Mid });
export const DepartmentChart = dynamic(() => import("./overview-charts").then((m) => m.DepartmentChart), { ssr: false, loading: Short });
