"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  LockKeyhole,
  ShoppingBag,
  Truck,
  PackageCheck,
  LoaderCircle,
  MapPin,
} from "lucide-react";
import { api, json } from "@/lib/api";
import { useStore } from "./store-provider";
import { money, type Order } from "@/lib/types";

type Totals = {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  coupon: string | null;
};
export function CheckoutPage() {
  const store = useStore();
  const router = useRouter();
  const [shipping, setShipping] = useState("standard");
  const [province, setProvince] = useState("AB");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState("");
  const [formError, setFormError] = useState("");
  const [couponError, setCouponError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const key = useRef("");
  useEffect(() => {
    key.current = crypto.randomUUID();
  }, []);
  useEffect(() => {
    if (!store.user || !store.bag.count) {
      setQuoteLoading(false);
      return;
    }
    const controller = new AbortController();
    setQuoteLoading(true);
    setQuoteError("");
    setTotals(null);
    api<Totals>("/checkout/quote", {
      ...json("POST", { shipping, province, coupon }),
      signal: controller.signal,
    })
      .then(setTotals)
      .catch((e) => {
        if (!controller.signal.aborted) setQuoteError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoteLoading(false);
      });
    return () => controller.abort();
  }, [
    shipping,
    province,
    coupon,
    store.user,
    store.bag.subtotal,
    store.bag.count,
  ]);
  if (store.loading)
    return (
      <div className="container page-loading">
        <LoaderCircle className="spin" /> Preparing checkout…
      </div>
    );
  if (!store.user)
    return (
      <div className="container empty-state page-empty">
        <LockKeyhole size={46} strokeWidth={1} />
        <span className="eyebrow">ONE SMALL STEP BEFORE YOU HEAD OUT</span>
        <h1>Make it your adventure.</h1>
        <p>
          Sign in or create an account to save your order and delivery details.
        </p>
        <button
          className="button primary"
          onClick={() => store.setAuthOpen(true)}
        >
          Sign in or create an account
        </button>
        <Link className="text-link" href="/shop">
          Keep exploring
        </Link>
      </div>
    );
  if (!store.bag.count)
    return (
      <div className="container empty-state page-empty">
        <ShoppingBag size={46} strokeWidth={1} />
        <h1>Your bag is taking the day off.</h1>
        <p>Add a few essentials before heading to checkout.</p>
        <Link className="button primary" href="/shop">
          Find your next essential
        </Link>
      </div>
    );
  return (
    <div className="container checkout-page">
      <div className="breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <Link href="/shop">The collection</Link>
        <span>/</span>
        <span>Checkout</span>
      </div>
      <div className="checkout-heading">
        <span className="eyebrow">YOUR NEXT ADVENTURE, ONE STEP CLOSER.</span>
        <h1>A good way to head out.</h1>
        <p>
          Demo checkout. No payment details are collected and no charges are
          made.
        </p>
      </div>
      <div className="checkout-layout">
        <form
          className="checkout-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (submitting.current || !totals || quoteLoading) return;
            submitting.current = true;
            setBusy(true);
            setFormError("");
            const f = new FormData(e.currentTarget);
            try {
              const { order } = await api<{ order: Order }>(
                "/checkout",
                json("POST", {
                  address: {
                    name: f.get("name"),
                    line1: f.get("line1"),
                    city: f.get("city"),
                    province,
                    postal_code: f.get("postal_code"),
                  },
                  shipping,
                  coupon,
                  idempotency_key: key.current,
                }),
              );
              await store.refreshBag();
              router.push(`/orders?id=${encodeURIComponent(order.id)}&new=true`);
            } catch (e) {
              setFormError((e as Error).message);
            } finally {
              setBusy(false);
              submitting.current = false;
            }
          }}
        >
          <section className="checkout-card">
            <h2>
              <MapPin size={21} /> Where are we headed?
            </h2>
            <p className="muted small">
              A sample Canadian address works for this demonstration.
            </p>
            <div className="form-stack">
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  defaultValue={store.user.name}
                  minLength={2}
                  maxLength={80}
                  required
                />
              </label>
              <label>
                Street address
                <input
                  name="line1"
                  autoComplete="street-address"
                  placeholder="123 Trail Avenue"
                  minLength={5}
                  maxLength={140}
                  required
                />
              </label>
              <div className="form-two">
                <label>
                  City
                  <input
                    name="city"
                    autoComplete="address-level2"
                    placeholder="Calgary"
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </label>
                <label>
                  Province / territory
                  <select
                    aria-label="Province or territory"
                    value={province}
                    autoComplete="address-level1"
                    onChange={(e) => setProvince(e.target.value)}
                  >
                    {Object.entries({
                      AB: "Alberta",
                      BC: "British Columbia",
                      MB: "Manitoba",
                      NB: "New Brunswick",
                      NL: "Newfoundland & Labrador",
                      NS: "Nova Scotia",
                      NT: "Northwest Territories",
                      NU: "Nunavut",
                      ON: "Ontario",
                      PE: "Prince Edward Island",
                      QC: "Quebec",
                      SK: "Saskatchewan",
                      YT: "Yukon",
                    }).map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="form-two">
                <label>
                  Postal code
                  <input
                    name="postal_code"
                    autoComplete="postal-code"
                    placeholder="T2P 1J9"
                    required
                    pattern="[A-Za-z][0-9][A-Za-z] ?[0-9][A-Za-z][0-9]"
                    maxLength={7}
                  />
                </label>
                <label>
                  Country
                  <input value="Canada" readOnly />
                </label>
              </div>
            </div>
          </section>
          <section className="checkout-card">
            <h2>
              <Truck size={21} /> Set your pace.
            </h2>
            <label
              className={`shipping-option ${shipping === "standard" ? "selected" : ""}`}
            >
              <input
                type="radio"
                name="shipping"
                value="standard"
                checked={shipping === "standard"}
                onChange={() => setShipping("standard")}
              />
              <span>
                <b>Standard delivery</b>
                <small>4–7 business days</small>
              </span>
              <strong>
                {store.bag.subtotal - (totals?.discount || 0) >= 15000
                  ? "On us"
                  : "$9.95"}
              </strong>
            </label>
            <label
              className={`shipping-option ${shipping === "express" ? "selected" : ""}`}
            >
              <input
                type="radio"
                name="shipping"
                value="express"
                checked={shipping === "express"}
                onChange={() => setShipping("express")}
              />
              <span>
                <b>Express delivery</b>
                <small>2–3 business days</small>
              </span>
              <strong>$19.95</strong>
            </label>
          </section>
          <section className="checkout-card demo-payment">
            <PackageCheck size={25} />
            <div>
              <h3>A practice run for your next adventure.</h3>
              <p>
                This creates a real database order and updates stock, using a
                simulated payment.
              </p>
            </div>
          </section>
          {formError && (
            <p role="alert" className="form-error">
              {formError}
            </p>
          )}
          <button
            className="button primary full checkout-submit"
            disabled={busy || quoteLoading || !totals || !!quoteError}
          >
            {busy ? (
              <>
                <LoaderCircle size={18} className="spin" /> Placing your order…
              </>
            ) : (
              <>
                Place demo order ·{" "}
                {totals ? money(totals.total) : "Calculating…"}
              </>
            )}
          </button>
          <p className="checkout-fine">
            <LockKeyhole size={14} /> Your order is saved securely to your
            account.
          </p>
        </form>
        <aside className="checkout-summary">
          <h2>
            Good things in your bag <span>({store.bag.count})</span>
          </h2>
          <div className="summary-items">
            {store.bag.items.map((item) => (
              <div key={item.product_id + item.size}>
                <img src={item.image} alt={item.name} />
                <span>
                  <b>{item.name}</b>
                  <small>
                    {item.size} · Qty {item.quantity}
                  </small>
                </span>
                <strong>{money(item.price * item.quantity)}</strong>
              </div>
            ))}
          </div>
          <div className="coupon-form">
            <label htmlFor="offer-code">
              A little something for the journey.
            </label>
            <div>
              <input
                id="offer-code"
                placeholder="Offer code"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                maxLength={30}
              />
              <button
                className="button outline"
                type="button"
                disabled={busy || !couponInput}
                onClick={async () => {
                  setCouponError("");
                  try {
                    await api(
                      "/checkout/quote",
                      json("POST", { shipping, province, coupon: couponInput }),
                    );
                    setCoupon(couponInput.toUpperCase());
                  } catch (e) {
                    setCouponError((e as Error).message);
                  }
                }}
              >
                Apply
              </button>
            </div>
            <small>Try TRAIL10 for 10% off a $50+ subtotal.</small>
            {couponError && (
              <p role="alert" className="form-error">
                {couponError}
              </p>
            )}
            {coupon && !quoteError && (
              <p className="coupon-applied">
                <Check size={14} /> {coupon} applied{" "}
                <button
                  onClick={() => {
                    setCoupon("");
                    setCouponInput("");
                  }}
                >
                  Remove
                </button>
              </p>
            )}
          </div>
          <dl className="totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{money(store.bag.subtotal)}</dd>
            </div>
            {!!totals?.discount && (
              <div className="discount-row">
                <dt>Your good find</dt>
                <dd>−{money(totals.discount)}</dd>
              </div>
            )}
            <div>
              <dt>Shipping</dt>
              <dd>
                {quoteLoading
                  ? "…"
                  : totals
                    ? totals.shipping
                      ? money(totals.shipping)
                      : "On us"
                    : "—"}
              </dd>
            </div>
            <div>
              <dt>Demo tax (5%)</dt>
              <dd>{totals ? money(totals.tax) : "—"}</dd>
            </div>
            <div className="grand-total">
              <dt>
                Total <small>CAD</small>
              </dt>
              <dd>{totals ? money(totals.total) : "—"}</dd>
            </div>
          </dl>
          {quoteError && (
            <p role="alert" className="form-error">
              {quoteError}
            </p>
          )}
          <Link className="text-link" href="/shop">
            Keep exploring
          </Link>
        </aside>
      </div>
    </div>
  );
}
