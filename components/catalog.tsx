"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Heart,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Mountain,
  Star,
  Check,
  Package,
  Footprints,
  Shirt,
  Tent,
  Backpack,
  ChevronDown,
} from "lucide-react";
import { useResource } from "@/lib/use-resource";
import { categories, money, type Product } from "@/lib/types";
import { useStore } from "./store-provider";

export function ProductCard({ product }: { product: Product }) {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const saved = store.saved.some((p) => p.id === product.id);
  const discount =
    product.compare_price && product.compare_price > product.price
      ? Math.round((1 - product.price / product.compare_price) * 100)
      : 0;
  return (
    <article className="product-card">
      <div
        className={`product-visual category-${categories.indexOf(product.category)}`}
      >
        <Link
          href={`/products?slug=${encodeURIComponent(product.slug)}`}
          aria-label={`View ${product.name}`}
        >
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            width={400}
            height={400}
          />
        </Link>
        {(product.badge || discount > 0) && (
          <span className={`product-badge ${discount ? "discount" : ""}`}>
            {discount ? `A good find · ${discount}% off` : product.badge}
          </span>
        )}
        <button
          className={`save-button ${saved ? "saved" : ""}`}
          aria-label={`${saved ? "Unsave" : "Save"} ${product.name}`}
          aria-pressed={saved}
          onClick={async () => {
            try {
              await store.toggleSaved(product);
            } catch (e) {
              store.toast((e as Error).message, true);
            }
          }}
        >
          <Heart
            size={18}
            fill={saved ? "currentColor" : "none"}
            strokeWidth={1.5}
          />
        </button>
        <div className="quick-add">
          <button
            disabled={busy || store.loading || !product.stock}
            onClick={async () => {
              if (product.sizes.length > 1) return;
              setBusy(true);
              try {
                await store.addItem(product);
              } catch (e) {
                store.toast((e as Error).message, true);
              } finally {
                setBusy(false);
              }
            }}
            aria-label={`Add ${product.name} to bag`}
            style={product.sizes.length > 1 ? { display: "none" } : undefined}
          >
            <Plus size={16} />{" "}
            {busy ? "Adding…" : !product.stock ? "Out of stock" : "Add to bag"}
          </button>
          {product.sizes.length > 1 && (
            <Link href={`/products?slug=${encodeURIComponent(product.slug)}`}>Choose your size</Link>
          )}
        </div>
        {!product.stock && <span className="stock-overlay">Back soon</span>}
      </div>
      <div className="product-info">
        <span className="product-category">{product.category}</span>
        <div className="product-title-row">
          <h3>
            <Link href={`/products?slug=${encodeURIComponent(product.slug)}`}>{product.name}</Link>
          </h3>
          <div className="product-price">
            {money(product.price)}
            {discount > 0 && <del>{money(product.compare_price!)}</del>}
          </div>
        </div>
        <p className="product-color">
          <span
            style={{
              background: [
                "#526252",
                "#7d7566",
                "#7b8b71",
                "#c77b4a",
                "#4c665c",
              ][categories.indexOf(product.category)],
            }}
          />{" "}
          {product.color}
        </p>
        <div className="product-rating">
          {product.review_count > 0 ? (
            <>
              <Star size={13} fill="currentColor" />
              <b>{product.rating}</b>
              <span>
                ({product.review_count}{" "}
                {product.review_count === 1 ? "review" : "reviews"})
              </span>
            </>
          ) : (
            <span>Ready for your first adventure</span>
          )}
        </div>
      </div>
    </article>
  );
}

export function Catalog({
  home = false,
  initialCategory = "",
  initialQuery = "",
  initialSale = false,
}: {
  home?: boolean;
  initialCategory?: string;
  initialQuery?: string;
  initialSale?: boolean;
}) {
  const [category, setCategory] = useState(initialCategory);
  const [q, setQ] = useState(initialQuery);
  const [search, setSearch] = useState(initialQuery);
  const [sort, setSort] = useState("featured");
  const [sale, setSale] = useState(initialSale);
  const [maxPrice, setMaxPrice] = useState(40000);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(home ? 8 : 12);
  const query = new URLSearchParams({
    q,
    category,
    sort,
    sale: String(sale),
    max_price: String(maxPrice),
    limit: String(limit),
  });
  const { data, error, loading, reload } = useResource<{
    products: Product[];
    total: number;
    categories: { name: string; count: number }[];
  }>(`/products?${query}`);
  const clear = () => {
    setCategory("");
    setQ("");
    setSearch("");
    setSale(false);
    setMaxPrice(40000);
  };
  const icons = [Backpack, Footprints, Shirt, Tent, Package];
  const Title = home ? "h2" : "h1";
  return (
    <section
      className={`catalog-section container ${home ? "home-catalog" : ""}`}
      id="collection"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">LESS SCROLLING. MORE EXPLORING.</span>
          <Title className="collection-title">
            {home
              ? "Your next adventure starts here."
              : initialSale
                ? "The good finds."
                : "Find your kind of outside."}
          </Title>
          <p className="muted">
            Thoughtfully chosen. Trail ready. Made for wherever you’re headed.
          </p>
        </div>
        {home && (
          <Link href="/shop" className="text-link">
            Explore all gear <Plus size={16} />
          </Link>
        )}
      </div>
      <div className="category-tabs">
        <button
          className={!category ? "selected" : ""}
          onClick={() => {
            setCategory("");
            setLimit(home ? 8 : 12);
          }}
        >
          <Mountain size={18} /> All gear
        </button>
        {categories.map((c, i) => {
          const Icon = icons[i];
          return (
            <button
              className={category === c ? "selected" : ""}
              key={c}
              onClick={() => {
                setCategory(c);
                setLimit(12);
              }}
            >
              <Icon size={18} />
              {c}
            </button>
          );
        })}
      </div>
      <div className="catalog-toolbar">
        <p>
          <b>{loading ? "…" : (data?.total ?? 0)}</b> essentials for the way out
        </p>
        <div>
          <button
            className={`filter-toggle ${filtersOpen ? "selected" : ""}`}
            onClick={() => setFiltersOpen(!filtersOpen)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal size={16} /> Filters
            {(sale || maxPrice < 40000) && <span className="filter-dot" />}
          </button>
          <label className="sort-label">
            Sort by{" "}
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="featured">Our favourites</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="rating">Top rated</option>
              <option value="name">Name: A to Z</option>
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </div>
      {filtersOpen && (
        <div className="filter-panel">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQ(search);
            }}
          >
            <label>
              Find a favourite
              <div className="input-with-icon">
                <Search size={17} />
                <input
                  aria-label="Search the collection"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  maxLength={100}
                  placeholder="Search the collection"
                />
                <button aria-label="Apply search">
                  <Check size={17} />
                </button>
              </div>
            </label>
          </form>
          <label>
            Maximum price · {money(maxPrice)}
            <input
              type="range"
              min="3000"
              max="40000"
              step="1000"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
            />
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={sale}
              onChange={(e) => setSale(e.target.checked)}
            />{" "}
            Only the good finds (on sale)
          </label>
          <button className="text-button" onClick={clear}>
            Reset filters
          </button>
        </div>
      )}
      {(q || category || sale) && (
        <div className="active-filters">
          {q && (
            <button
              onClick={() => {
                setQ("");
                setSearch("");
              }}
            >
              “{q}” <X size={13} />
            </button>
          )}
          {category && (
            <button onClick={() => setCategory("")}>
              {category} <X size={13} />
            </button>
          )}
          {sale && (
            <button onClick={() => setSale(false)}>
              On sale <X size={13} />
            </button>
          )}
        </div>
      )}
      {error ? (
        <div className="empty-state error-state">
          <Package size={38} />
          <h3>The gear shelf is taking a moment.</h3>
          <p>{error}</p>
          <button className="button primary" onClick={reload}>
            Try again
          </button>
        </div>
      ) : loading && !data ? (
        <div className="product-grid" aria-label="Loading products">
          {Array.from({ length: 8 }, (_, i) => (
            <div className="skeleton-card" key={i}>
              <div />
              <span />
              <span />
            </div>
          ))}
        </div>
      ) : data && !data.products.length ? (
        <div className="empty-state">
          <Search size={42} strokeWidth={1} />
          <h3>No gear on this trail.</h3>
          <p>Try another search or give your filters a little more room.</p>
          <button className="button primary" onClick={clear}>
            Clear filters
          </button>
        </div>
      ) : (
        <div
          className={`product-grid ${loading ? "refreshing" : ""}`}
          aria-busy={loading}
        >
          {data?.products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
      {data && data.total > data.products.length && (
        <div className="load-more">
          <p className="muted">A few more good things to discover.</p>
          <button
            className="button outline"
            disabled={loading}
            onClick={() => setLimit(limit + 12)}
          >
            {loading
              ? "Loading…"
              : `Explore more gear (${data.total - data.products.length})`}
          </button>
        </div>
      )}
    </section>
  );
}
