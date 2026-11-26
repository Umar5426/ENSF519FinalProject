"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Package,
  Heart,
  LoaderCircle,
  Check,
  Mountain,
  MapPin,
  Truck,
  X,
} from "lucide-react";
import { useStore } from "./store-provider";
import { useResource } from "@/lib/use-resource";
import { api, json } from "@/lib/api";
import { date, money, type Order } from "@/lib/types";
import { ProductCard } from "./catalog";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading, setAuthOpen } = useStore();
  if (loading)
    return (
      <div className="container page-loading">
        <LoaderCircle className="spin" /> Getting things ready…
      </div>
    );
  if (!user)
    return (
      <div className="container empty-state page-empty">
        <Mountain size={46} strokeWidth={1} />
        <h1>Your adventure, all in one place.</h1>
        <p>Sign in to see your orders and saved gear.</p>
        <button className="button primary" onClick={() => setAuthOpen(true)}>
          Sign in or create an account
        </button>
      </div>
    );
  return children;
}
export function AccountPage() {
  return (
    <AuthGate>
      <AccountContent />
    </AuthGate>
  );
}
function AccountContent() {
  const { user } = useStore();
  const { data, error, loading, reload } = useResource<{ orders: Order[] }>(
    "/orders",
  );
  return (
    <div className="container account-page">
      <span className="eyebrow">MAKE YOURSELF AT HOME</span>
      <div className="section-heading">
        <div>
          <h1>Hey, {user?.name.split(" ")[0]}.</h1>
          <p className="muted">A little history of getting out there.</p>
        </div>
        <Link className="button outline" href="/wishlist">
          <Heart size={17} /> Your saved gear
        </Link>
      </div>
      <div className="account-tabs">
        <span className="selected">Your orders</span>
        {user?.role === "admin" && <Link href="/admin">Store dashboard</Link>}
      </div>
      {loading && <p className="muted">Finding your adventures…</p>}
      {error && (
        <div className="empty-state">
          <p role="alert">{error}</p>
          <button className="button outline" onClick={reload}>
            Try again
          </button>
        </div>
      )}
      {data && !data.orders.length && (
        <div className="empty-state">
          <Package size={48} strokeWidth={1} />
          <h2>Your story starts here.</h2>
          <p>Once you place an order, you’ll find it right here.</p>
          <Link className="button primary" href="/shop">
            Find your next essential
          </Link>
        </div>
      )}
      <div className="orders-list">
        {data?.orders.map((order) => (
          <article className="order-card" key={order.id}>
            <div className="order-card-heading">
              <div>
                <b>{order.id}</b>
                <small>Placed {date(order.created_at)}</small>
              </div>
              <Status status={order.status} />
              <strong>{money(order.total)}</strong>
              <Link
                className="button outline small-button"
                href={`/orders?id=${encodeURIComponent(order.id)}`}
              >
                View order
              </Link>
            </div>
            <div className="order-card-items">
              {order.items.map((i) => (
                <div key={i.product_id + i.size}>
                  <img src={i.image} alt={i.name} />
                  <span>
                    {i.name}
                    <small>
                      {i.size} · Qty {i.quantity}
                    </small>
                  </span>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function Status({ status }: { status: string }) {
  return (
    <span className={`status-badge status-${status}`}>
      {status === "cancelled" ? (
        <X size={12} />
      ) : status === "delivered" ? (
        <Check size={12} />
      ) : (
        <span />
      )}
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function WishlistPage() {
  return (
    <AuthGate>
      <WishlistContent />
    </AuthGate>
  );
}
function WishlistContent() {
  const { saved } = useStore();
  return (
    <div className="container wishlist-page">
      <span className="eyebrow">A FEW THINGS FOR SOMEDAY</span>
      <h1>Your saved gear.</h1>
      <p className="muted">
        Keep the good finds close. Come back when the trail calls.
      </p>
      {saved.length ? (
        <div className="product-grid">
          {saved.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Heart size={48} strokeWidth={1} />
          <h2>A little room for inspiration.</h2>
          <p>Tap the heart on any product to save it for later.</p>
          <Link href="/shop" className="button primary">
            Explore the collection
          </Link>
        </div>
      )}
    </div>
  );
}

export function OrderPage({ id, isNew }: { id: string; isNew: boolean }) {
  return (
    <AuthGate>
      <OrderContent id={id} isNew={isNew} />
    </AuthGate>
  );
}
function OrderContent({ id, isNew }: { id: string; isNew: boolean }) {
  const { data, error, loading, reload } = useResource<{ order: Order }>(
    `/orders/${encodeURIComponent(id)}`,
  );
  const { toast } = useStore();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  if (loading && !data)
    return (
      <div className="container page-loading">
        <LoaderCircle className="spin" /> Finding your order…
      </div>
    );
  if (error || !data)
    return (
      <div className="container empty-state page-empty">
        <h1>We couldn’t find this adventure.</h1>
        <p>{error}</p>
        <Link className="button primary" href="/account">
          Your orders
        </Link>
      </div>
    );
  const o = data.order;
  const steps = ["confirmed", "packing", "shipped", "delivered"];
  return (
    <div className="container order-page">
      <div className="breadcrumb">
        <Link href="/account">Your orders</Link>
        <span>/</span>
        <span>{o.id}</span>
      </div>
      {isNew && (
        <div className="order-success">
          <span>
            <Check size={26} />
          </span>
          <span className="eyebrow">YOUR ADVENTURE IS ON ITS WAY.</span>
          <h1>Good things are coming.</h1>
          <p>Your demo order has been saved. The next chapter is out there.</p>
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="eyebrow">ORDER {o.id}</span>
          {!isNew && <h1>A little closer to out there.</h1>}
          <p className="muted">Placed {date(o.created_at)} · Demo payment</p>
        </div>
        <Status status={o.status} />
      </div>
      {o.status !== "cancelled" && (
        <div className="order-progress">
          {steps.map((step, i) => (
            <div
              key={step}
              className={i <= steps.indexOf(o.status) ? "complete" : ""}
            >
              <span>
                {i < steps.indexOf(o.status) ? (
                  <Check size={16} />
                ) : (
                  <Package size={17} />
                )}
              </span>
              <b>{step.charAt(0).toUpperCase() + step.slice(1)}</b>
            </div>
          ))}
        </div>
      )}
      <div className="order-detail-grid">
        <section className="checkout-card">
          <h2>The good things inside</h2>
          {o.items.map((i) => (
            <div className="order-item" key={i.product_id + i.size}>
              <img src={i.image} alt={i.name} />
              <div>
                <b>{i.name}</b>
                <small>
                  {i.size} · Qty {i.quantity}
                </small>
              </div>
              <strong>{money(i.price * i.quantity)}</strong>
            </div>
          ))}
          <dl className="totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{money(o.subtotal)}</dd>
            </div>
            {!!o.discount && (
              <div>
                <dt>Discount ({o.coupon})</dt>
                <dd>−{money(o.discount)}</dd>
              </div>
            )}
            <div>
              <dt>Shipping</dt>
              <dd>{o.shipping ? money(o.shipping) : "On us"}</dd>
            </div>
            <div>
              <dt>Demo tax</dt>
              <dd>{money(o.tax)}</dd>
            </div>
            <div className="grand-total">
              <dt>Total CAD</dt>
              <dd>{money(o.total)}</dd>
            </div>
          </dl>
        </section>
        <aside>
          <section className="checkout-card">
            <h2>
              <MapPin size={20} /> Your destination
            </h2>
            <p>
              {o.address?.name}
              <br />
              {o.address?.line1}
              <br />
              {o.address?.city}, {o.address?.province}
              <br />
              {o.address?.postal_code}
              <br />
              Canada
            </p>
          </section>
          <section className="checkout-card">
            <h2>Along the way</h2>
            <ol className="event-list">
              {o.events?.map((e, i) => (
                <li key={i}>
                  <b>{e.status.charAt(0).toUpperCase() + e.status.slice(1)}</b>
                  <small>
                    {new Date(e.created_at).toLocaleString("en-CA")}
                  </small>
                </li>
              ))}
            </ol>
          </section>
          {["confirmed", "packing"].includes(o.status) && (
            <div className="cancel-order">
              {confirm ? (
                <>
                  <p>
                    Cancel this order? The items will return to available stock.
                  </p>
                  <div className="form-buttons">
                    <button
                      className="button danger"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await api(`/orders/${o.id}/cancel`, json("POST"));
                          reload();
                          setConfirm(false);
                          toast(
                            "Order cancelled. Your items are back on the shelf.",
                          );
                        } catch (e) {
                          toast((e as Error).message, true);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {busy ? "Cancelling…" : "Yes, cancel order"}
                    </button>
                    <button
                      className="text-button"
                      onClick={() => setConfirm(false)}
                    >
                      Keep it
                    </button>
                  </div>
                </>
              ) : (
                <button
                  className="text-button"
                  onClick={() => setConfirm(true)}
                >
                  Change of plans? Cancel this order
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
      <Link className="button outline" href="/shop">
        Back to the collection
      </Link>
    </div>
  );
}
