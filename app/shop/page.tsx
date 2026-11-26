import { Suspense } from "react";
import { ShopRoute } from "@/components/route-content";

export const metadata = { title: "Explore the collection" };
export default function Shop() {
  return <Suspense fallback={<div className="container loading-state">Loading the collection…</div>}><ShopRoute /></Suspense>;
}
