import { Suspense } from "react";
import { OrderRoute } from "@/components/route-content";

export const metadata = { title: "Your order" };
export default function Page() {
  return <Suspense fallback={<div className="container loading-state">Loading your order…</div>}><OrderRoute /></Suspense>;
}
