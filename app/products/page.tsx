import { Suspense } from "react";
import { ProductRoute } from "@/components/route-content";

export const metadata = { title: "Explore the gear" };
export default function Page() {
  return <Suspense fallback={<div className="container loading-state">Loading gear…</div>}><ProductRoute /></Suspense>;
}
