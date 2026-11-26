"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ProductDetail } from "./product-detail";
import { OrderPage } from "./account";
import { Catalog } from "./catalog";
import { Benefits } from "./chrome";

export function ProductRoute() {
  const slug = useSearchParams().get("slug");
  return slug ? <ProductDetail key={slug} slug={slug} /> : <ShopRoute />;
}

export function OrderRoute() {
  const params = useSearchParams();
  const id = params.get("id");
  return id ? <OrderPage key={id} id={id} isNew={params.get("new") === "true"} /> : (
    <div className="container empty-state"><h1>Your orders</h1><Link href="/account">View your account and order history</Link></div>
  );
}

export function ShopRoute() {
  const params = useSearchParams();
  const category = params.get("category") || "";
  const q = params.get("q") || "";
  const sale = params.get("sale") === "true";
  return <>
    <div className="container breadcrumb">
      <Link href="/">Home</Link><span>/</span><span>The collection</span>
      {category && <><span>/</span><span>{category}</span></>}
    </div>
    <Catalog key={`${category}-${q}-${sale}`} initialCategory={category} initialQuery={q} initialSale={sale} />
    <Benefits />
  </>;
}
