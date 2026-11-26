import { OrderPage } from "@/components/account";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const [{ id }, p] = await Promise.all([params, searchParams]);
  return <OrderPage id={id} isNew={p.new === "true"} />;
}
