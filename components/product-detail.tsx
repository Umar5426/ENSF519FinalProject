"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Heart,
  Minus,
  Plus,
  Star,
  Truck,
  ShieldCheck,
  Check,
  Trash2,
  Pencil,
  LoaderCircle,
} from "lucide-react";
import { useResource } from "@/lib/use-resource";
import { api, json } from "@/lib/api";
import { money, date, type Product, type Review } from "@/lib/types";
import { useStore } from "./store-provider";
import { ProductCard } from "./catalog";

export function ProductDetail({ slug }: { slug: string }) {
  const { data, error, loading, reload } = useResource<{ product: Product }>(
    `/products/${encodeURIComponent(slug)}`,
  );
  const related = useResource<{ products: Product[] }>(
    data
      ? `/products?category=${encodeURIComponent(data.product.category)}&limit=5`
      : null,
  );
  const store = useStore();
  const [size, setSize] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  if (loading && !data)
    return (
      <div className="container page-loading">
        <LoaderCircle className="spin" /> Getting your gear ready…
      </div>
    );
  if (error || !data)
    return (
      <div className="container empty-state">
        <h1>We lost this trail.</h1>
        <p>{error || "This product is unavailable."}</p>
        <Link className="button primary" href="/shop">
          Back to the collection
        </Link>
      </div>
    );
  const p = data.product;
  const selected = size || p.sizes[0];
  const saved = store.saved.some((item) => item.id === p.id);
  return (
    <>
      <div className="container breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <Link href="/shop">The collection</Link>
        <span>/</span>
        <span>{p.name}</span>
      </div>
      <section className="container product-detail">
        <div
          className={`detail-visual category-${["Packs", "Footwear", "Apparel", "Camp & sleep", "Accessories"].indexOf(p.category)}`}
        >
          <span className="product-badge">
            {p.badge || "A NORTHLINE ESSENTIAL"}
          </span>
          <img src={p.image} alt={p.name} width={650} height={650} />
          <span className="detail-visual-note">
            THOUGHTFULLY CHOSEN. READY FOR OUT THERE.
          </span>
        </div>
        <div className="detail-info">
          <Link
            className="eyebrow"
            href={`/shop?category=${encodeURIComponent(p.category)}`}
          >
            {p.category}
          </Link>
          <h1>{p.name}</h1>
          <div className="detail-rating">
            {p.review_count ? (
              <>
                <Star size={16} fill="currentColor" />
                <b>{p.rating}</b>
                <a href="#reviews">
                  {p.review_count} {p.review_count === 1 ? "review" : "reviews"}
                </a>
              </>
            ) : (
              <a href="#reviews">Be the first to share your trail story</a>
            )}
          </div>
          <div className="detail-price">
            <strong>{money(p.price)}</strong>
            {p.compare_price && p.compare_price > p.price && (
              <>
                <del>{money(p.compare_price)}</del>
                <span>Save {money(p.compare_price - p.price)}</span>
              </>
            )}
            <small>CAD</small>
          </div>
          <p className="detail-description">{p.description}</p>
          <div className="detail-color">
            <span>
              Colour <b>{p.color}</b>
            </span>
            <span className="color-swatch" />
          </div>
          <div className="size-label">
            {p.sizes.length > 1 ? "Choose your size" : "Size"}
            <span>{selected}</span>
          </div>
          <div className="size-options">
            {p.sizes.map((s) => (
              <button
                key={s}
                className={selected === s ? "selected" : ""}
                aria-pressed={selected === s}
                onClick={() => setSize(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <p className={`stock-note ${p.stock < 10 ? "low" : ""}`}>
            <span />
            {p.stock
              ? p.stock < 10
                ? `Only ${p.stock} left — ready for your next trip`
                : "In stock and ready to head out"
              : "Out of stock — back on the trail soon"}
          </p>
          <div className="add-to-bag-row">
            <div className="quantity-control">
              <button
                aria-label="Decrease quantity"
                disabled={qty <= 1}
                onClick={() => setQty(qty - 1)}
              >
                <Minus size={16} />
              </button>
              <span>{qty}</span>
              <button
                aria-label="Increase quantity"
                disabled={qty >= Math.min(20, p.stock)}
                onClick={() => setQty(qty + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              className="button primary"
              disabled={busy || store.loading || !p.stock}
              onClick={async () => {
                setBusy(true);
                try {
                  await store.addItem(p, selected, qty);
                } catch (e) {
                  store.toast((e as Error).message, true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy
                ? "Adding…"
                : p.stock
                  ? `Add to bag · ${money(p.price * qty)}`
                  : "Back soon"}
            </button>
            <button
              className={`button outline square ${saved ? "saved" : ""}`}
              aria-label={saved ? "Unsave product" : "Save product"}
              aria-pressed={saved}
              onClick={async () => {
                try {
                  await store.toggleSaved(p);
                } catch (e) {
                  store.toast((e as Error).message, true);
                }
              }}
            >
              <Heart size={21} fill={saved ? "currentColor" : "none"} />
            </button>
          </div>
          <div className="detail-delivery">
            <span>
              <Truck size={19} /> Free standard shipping on orders $150+
            </span>
            <span>
              <ShieldCheck size={19} /> 30 days to find your fit
            </span>
          </div>
          <details className="product-accordion" open>
            <summary>The little details</summary>
            <dl>
              {Object.entries(p.specs).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </details>
          <details className="product-accordion">
            <summary>Shipping & returns</summary>
            <p>
              Standard delivery is 4–7 business days. Express delivery is 2–3
              business days for $19.95. Visit{" "}
              <Link href="/help">shipping & returns</Link> for the details.
            </p>
          </details>
        </div>
      </section>
      <Reviews product={p} onChange={reload} />
      {related.data && related.data.products.some((i) => i.id !== p.id) && (
        <section className="container related-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">GOOD COMPANY FOR YOUR GEAR</span>
              <h2>Better together, out there.</h2>
            </div>
          </div>
          <div className="product-grid">
            {related.data.products
              .filter((i) => i.id !== p.id)
              .slice(0, 4)
              .map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
          </div>
        </section>
      )}
    </>
  );
}

function Reviews({
  product,
  onChange,
}: {
  product: Product;
  onChange: () => void;
}) {
  const { data, error, reload } = useResource<{ reviews: Review[] }>(
    `/products/${product.id}/reviews`,
  );
  const { user, setAuthOpen, toast } = useStore();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const own = data?.reviews.find((r) => r.user_id === user?.id);
  const refresh = () => {
    reload();
    onChange();
  };
  return (
    <section className="container reviews-section" id="reviews">
      <div className="section-heading">
        <div>
          <span className="eyebrow">STORIES FROM OUT THERE</span>
          <h2>Good gear. Honest words.</h2>
        </div>
        <button
          className="button outline"
          onClick={() => (user ? setEditing(!editing) : setAuthOpen(true))}
        >
          {own ? "Edit your review" : "Share your experience"}
        </button>
      </div>
      {editing && user && (
        <form
          className="review-form form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setFormError("");
            const f = new FormData(e.currentTarget);
            try {
              await api(
                `/products/${product.id}/review`,
                json("PUT", {
                  rating: Number(f.get("rating")),
                  title: f.get("title"),
                  body: f.get("body"),
                }),
              );
              setEditing(false);
              refresh();
              toast("Your review is saved. Thanks for sharing.");
            } catch (e) {
              setFormError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-two">
            <label>
              Your rating
              <select name="rating" defaultValue={own?.rating || 5}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "star" : "stars"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              A few words to sum it up
              <input
                name="title"
                defaultValue={own?.title || ""}
                required
                minLength={3}
                maxLength={100}
                placeholder="Your review title"
              />
            </label>
          </div>
          <label>
            Your experience
            <textarea
              name="body"
              defaultValue={own?.body || ""}
              required
              minLength={10}
              maxLength={1500}
              rows={3}
              placeholder="What worked well on your adventure?"
            />
          </label>
          {formError && (
            <p role="alert" className="form-error">
              {formError}
            </p>
          )}
          <div className="form-buttons">
            <button className="button primary" disabled={busy}>
              {busy ? "Saving…" : "Save review"}
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!data?.reviews.length && !error ? (
        <p className="reviews-empty">
          Every adventure has a first story. This one could be yours.
        </p>
      ) : (
        <div className="review-list">
          {data?.reviews.map((r) => (
            <article key={r.id} className="review-card">
              <div className="review-author">
                <span className="avatar">{r.name.charAt(0)}</span>
                <div>
                  <b>{r.name}</b>
                  <small>{date(r.created_at)}</small>
                </div>
                {!!r.verified && (
                  <span className="verified">
                    <Check size={13} /> Verified order
                  </span>
                )}
              </div>
              <div className="stars" aria-label={`${r.rating} out of 5 stars`}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    size={14}
                    fill={i < r.rating ? "currentColor" : "none"}
                  />
                ))}
              </div>
              <h3>{r.title}</h3>
              <p>{r.body}</p>
              {r.user_id === user?.id && (
                <div className="review-actions">
                  <button onClick={() => setEditing(true)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await api(
                          `/products/${product.id}/review`,
                          json("DELETE"),
                        );
                        refresh();
                        toast("Your review has been deleted.");
                      } catch (e) {
                        toast((e as Error).message, true);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
