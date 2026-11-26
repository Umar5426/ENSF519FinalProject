import Link from "next/link";
export const metadata = { title: "Shipping & returns" };
export default function Help() {
  return (
    <div className="container help-page">
      <span className="eyebrow">A LITTLE HELP ALONG THE WAY</span>
      <h1>Good to know before you go.</h1>
      <p className="muted">
        This is an academic demonstration store. Orders and inventory are saved,
        but no products are shipped or payments collected.
      </p>
      {[
        [
          "How does delivery work?",
          "The demo offers standard delivery (4–7 business days, $9.95) and express delivery (2–3 business days, $19.95). Standard delivery becomes free when your subtotal after discounts reaches $150.",
        ],
        [
          "Can I cancel an order?",
          "Yes. Open Your orders, choose the order, and select Cancel while it is confirmed or packing. Stock is restored automatically. Shipped, delivered, and previously cancelled orders cannot be cancelled again.",
        ],
        [
          "How do returns work?",
          "The storefront illustrates a 30-day return policy. As this is a demonstration store, no physical goods change hands. Cancellation is available before an order is marked shipped.",
        ],
        [
          "Is the tax calculation final?",
          "Checkout uses an illustrative flat 5% demo tax on the merchandise subtotal after discounts. It is not a production tax calculator.",
        ],
        [
          "How can I save my gear?",
          "Create an account to save your bag, favourite products, reviews, and order history. Your signed-in bag stays available when you return on another device.",
        ],
        [
          "Where can I find my orders?",
          "Sign in and open Your orders from the account menu. Each order includes its saved items, delivery address, total, and status timeline.",
        ],
      ].map(([q, a]) => (
        <details key={q} className="help-detail">
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
      <Link href="/shop" className="button primary">
        Back to the collection
      </Link>
    </div>
  );
}
