import Link from "next/link";
import { Catalog } from "@/components/catalog";
import { Benefits } from "@/components/chrome";
export const metadata = { title: "Explore the collection" };
export default async function Shop({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const p = await searchParams;
  const category = typeof p.category === "string" ? p.category : "";
  const q = typeof p.q === "string" ? p.q : "";
  const sale = p.sale === "true";
  return (
    <>
      <div className="container breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <span>The collection</span>
        {category && (
          <>
            <span>/</span>
            <span>{category}</span>
          </>
        )}
      </div>
      <Catalog
        key={`${category}-${q}-${sale}`}
        initialCategory={category}
        initialQuery={q}
        initialSale={sale}
      />
      <Benefits />
    </>
  );
}
