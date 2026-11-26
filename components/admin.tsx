"use client";
import Link from "next/link";
import { useState } from "react";
import {
  BarChart3,
  Package,
  ShoppingBag,
  Users,
  Activity,
  Plus,
  Search,
  Pencil,
  Archive,
  RotateCcw,
  AlertTriangle,
  LoaderCircle,
  X,
  Mountain,
  Banknote,
} from "lucide-react";
import { useStore, Modal } from "./store-provider";
import { AuthGate, Status } from "./account";
import { useResource } from "@/lib/use-resource";
import { api, json } from "@/lib/api";
import { categories, money, date, type Product, type Order } from "@/lib/types";

type Dashboard = {
  stats: {
    revenue: number;
    orders: number;
    customers: number;
    pending: number;
    low_stock: number;
    products: number;
  };
  daily: { day: string; revenue: number; orders: number }[];
  recent_orders: Order[];
  audit: {
    id: number;
    actor: string;
    action: string;
    entity_id: string;
    details: string;
    created_at: string;
  }[];
};
export function AdminPage() {
  return (
    <AuthGate>
      <AdminGuard />
    </AuthGate>
  );
}
function AdminGuard() {
  const { user } = useStore();
  if (user?.role !== "admin")
    return (
      <div className="container empty-state page-empty">
        <Mountain size={45} />
        <h1>This trail is for the store team.</h1>
        <p>
          Your account has customer access. Explore your orders or the
          collection.
        </p>
        <Link href="/account" className="button primary">
          Back to your account
        </Link>
      </div>
    );
  return <AdminContent />;
}
function AdminContent() {
  const { data, error, loading, reload } =
    useResource<Dashboard>("/admin/dashboard");
  const inventory = useResource<{ products: Product[] }>("/admin/products");
  const [tab, setTab] = useState("Overview");
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<Product | "new" | null>(null);
  const [archive, setArchive] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const { toast } = useStore();
  const refresh = () => {
    reload();
    inventory.reload();
  };
  const changeStatus = async (id: string, status: string) => {
    setBusy(true);
    try {
      await api(`/admin/orders/${id}`, json("PATCH", { status }));
      reload();
      toast("Order status updated.");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const shownProducts =
    inventory.data?.products.filter((p) =>
      `${p.name} ${p.category}`.toLowerCase().includes(query.toLowerCase()),
    ) || [];
  const shownOrders =
    data?.recent_orders.filter(
      (o) => !statusFilter || o.status === statusFilter,
    ) || [];
  return (
    <div className="container admin-page">
      <div className="admin-top">
        <div>
          <span className="eyebrow">NORTHLINE · BEHIND THE COUNTER</span>
          <h1>A good day at the store.</h1>
          <p className="muted">
            The gear, the orders, and the people going places.
          </p>
        </div>
        <Link href="/" className="button outline">
          View storefront
        </Link>
      </div>
      <div className="admin-tabs">
        {[
          [BarChart3, "Overview"],
          [Package, "Inventory"],
          [ShoppingBag, "Orders"],
          [Activity, "Activity"],
        ].map(([Icon, label]) => {
          const ItemIcon = Icon as typeof Package;
          return (
            <button
              key={String(label)}
              className={tab === label ? "selected" : ""}
              onClick={() => setTab(String(label))}
            >
              <ItemIcon size={17} />
              {String(label)}
              {label === "Orders" && !!data?.stats.pending && (
                <span>{data.stats.pending}</span>
              )}
            </button>
          );
        })}
        <button className="admin-refresh" disabled={loading} onClick={refresh}>
          <RotateCcw size={16} /> Refresh
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {loading && !data && (
        <div className="page-loading">
          <LoaderCircle className="spin" /> Opening the store…
        </div>
      )}
      {tab === "Overview" && data && (
        <>
          <div className="stat-grid">
            {[
              [
                Banknote,
                "Demo revenue",
                money(data.stats.revenue),
                "Excludes cancelled orders",
              ],
              [
                ShoppingBag,
                "Orders",
                data.stats.orders,
                `${data.stats.pending} awaiting fulfilment`,
              ],
              [
                Users,
                "Customers",
                data.stats.customers,
                "Registered customer accounts",
              ],
              [
                Package,
                "Live products",
                data.stats.products,
                `${data.stats.low_stock} with fewer than 10 in stock`,
              ],
            ].map(([Icon, label, value, note]) => {
              const ItemIcon = Icon as typeof Package;
              return (
                <div className="stat-card" key={String(label)}>
                  <div>
                    <span>{String(label)}</span>
                    <ItemIcon size={19} />
                  </div>
                  <strong>{String(value)}</strong>
                  <small>{String(note)}</small>
                </div>
              );
            })}
          </div>
          <div className="dashboard-grid">
            <section className="dashboard-card">
              <div className="section-heading">
                <div>
                  <h2>A view from here.</h2>
                  <p className="muted small">
                    Demo order revenue · latest 14 active days
                  </p>
                </div>
                <span className="chart-key">CAD</span>
              </div>
              {data.daily.length ? (
                <div
                  className="revenue-chart"
                  role="img"
                  aria-label="Daily order revenue bar chart"
                >
                  {data.daily.map((d) => (
                    <div key={d.day}>
                      <span className="bar-value">{money(d.revenue)}</span>
                      <div className="bar-track">
                        <span
                          style={{
                            height: `${Math.max(4, (d.revenue / Math.max(...data.daily.map((x) => x.revenue), 1)) * 100)}%`,
                          }}
                          title={`${d.day}: ${money(d.revenue)}, ${d.orders} orders`}
                        />
                      </div>
                      <small>
                        {date(d.day + "T12:00:00Z").replace(/, \d{4}/, "")}
                      </small>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="chart-empty">
                  <BarChart3 size={36} strokeWidth={1} />
                  <h3>A fresh start.</h3>
                  <p>Your first order will put a little life in this chart.</p>
                </div>
              )}
            </section>
            <section className="dashboard-card low-stock">
              <AlertTriangle size={22} />
              <h2>A little attention here.</h2>
              <p className="muted small">
                Keep the shelf ready for the next adventure.
              </p>
              {inventory.data?.products
                .filter((p) => p.active && p.stock < 10)
                .map((p) => (
                  <button key={p.id} onClick={() => setEditor(p)}>
                    <img src={p.image} alt="" />
                    <span>
                      <b>{p.name}</b>
                      <small>{p.stock} in stock</small>
                    </span>
                    <Pencil size={15} />
                  </button>
                ))}
              {!data.stats.low_stock && (
                <p>Everything is well stocked. Looking good.</p>
              )}
            </section>
          </div>
          <section className="dashboard-card">
            <div className="section-heading">
              <h2>Fresh from the trailhead.</h2>
              <button className="text-link" onClick={() => setTab("Orders")}>
                All orders
              </button>
            </div>
            <OrdersTable
              orders={data.recent_orders.slice(0, 5)}
              busy={busy}
              changeStatus={changeStatus}
            />
          </section>
        </>
      )}
      {tab === "Inventory" && (
        <section className="dashboard-card inventory-card">
          <div className="section-heading">
            <div>
              <h2>A well-stocked shelf.</h2>
              <p className="muted small">
                Create, edit, archive, and restore your products.
              </p>
            </div>
            <button className="button primary" onClick={() => setEditor("new")}>
              <Plus size={17} /> Add product
            </button>
          </div>
          <div className="input-with-icon inventory-search">
            <Search size={18} />
            <input
              aria-label="Search inventory"
              placeholder="Search products or categories"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {inventory.error && (
            <p role="alert" className="form-error">
              {inventory.error}
            </p>
          )}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Visibility</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shownProducts.map((p) => (
                  <tr key={p.id} className={!p.active ? "archived-row" : ""}>
                    <td>
                      <div className="table-product">
                        <img src={p.image} alt="" />
                        <span>
                          <b>{p.name}</b>
                          <small>{p.color}</small>
                        </span>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td>{money(p.price)}</td>
                    <td>
                      <span className={p.stock < 10 ? "low-stock-text" : ""}>
                        {p.stock} units
                      </span>
                    </td>
                    <td>
                      <span className={`visibility ${p.active ? "live" : ""}`}>
                        {p.active ? "Live" : "Archived"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          className="icon-button"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => setEditor(p)}
                        >
                          <Pencil size={16} />
                        </button>
                        {p.active ? (
                          <button
                            className="icon-button"
                            aria-label={`Archive ${p.name}`}
                            onClick={() => setArchive(p)}
                          >
                            <Archive size={16} />
                          </button>
                        ) : (
                          <button
                            className="icon-button"
                            aria-label={`Restore ${p.name}`}
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await api(
                                  `/admin/products/${p.id}/restore`,
                                  json("POST"),
                                );
                                refresh();
                                toast("Product restored to the collection.");
                              } catch (e) {
                                toast((e as Error).message, true);
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            <RotateCcw size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!shownProducts.length && (
            <p className="reviews-empty">No products match your search.</p>
          )}
        </section>
      )}
      {tab === "Orders" && (
        <section className="dashboard-card">
          <div className="section-heading">
            <div>
              <h2>Good things, going places.</h2>
              <p className="muted small">
                Latest 100 orders. Move each order through its fulfilment steps.
              </p>
            </div>
            <select
              aria-label="Filter orders by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              {[
                "confirmed",
                "packing",
                "shipped",
                "delivered",
                "cancelled",
              ].map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <OrdersTable
            orders={shownOrders}
            busy={busy}
            changeStatus={changeStatus}
          />
        </section>
      )}
      {tab === "Activity" && (
        <section className="dashboard-card">
          <h2>The store logbook.</h2>
          <p className="muted">
            Latest 30 management changes, with an actor and timestamp.
          </p>
          <div className="activity-list">
            {data?.audit.map((a) => (
              <div key={a.id}>
                <span className="activity-icon">
                  <Activity size={17} />
                </span>
                <div>
                  <b>{a.action.replaceAll(".", " ").replaceAll("_", " ")}</b>
                  <p>
                    {a.actor} · {a.entity_id}
                  </p>
                  <small>
                    {JSON.stringify(JSON.parse(a.details))
                      .replace(/[{}"]/g, "")
                      .replaceAll(",", " · ")}
                  </small>
                </div>
                <time>{new Date(a.created_at).toLocaleString("en-CA")}</time>
              </div>
            ))}
            {!data?.audit.length && (
              <p className="reviews-empty">
                The logbook is ready. Your next product or order update will
                appear here.
              </p>
            )}
          </div>
        </section>
      )}
      {editor && (
        <ProductEditor
          product={editor}
          close={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            refresh();
          }}
        />
      )}
      {archive && (
        <Modal title="Archive product" close={() => setArchive(null)}>
          <span className="eyebrow">A LITTLE SHELF MAINTENANCE</span>
          <h2>Set this one aside?</h2>
          <p>
            Archiving <b>{archive.name}</b> removes it from the collection.
            Existing order records stay intact, and you can restore it any time.
          </p>
          <div className="form-buttons">
            <button
              className="button danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api(`/admin/products/${archive.id}`, json("DELETE"));
                  setArchive(null);
                  refresh();
                  toast("Product archived.");
                } catch (e) {
                  toast((e as Error).message, true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Archiving…" : "Archive product"}
            </button>
            <button className="button outline" onClick={() => setArchive(null)}>
              Keep on shelf
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function OrdersTable({
  orders,
  busy,
  changeStatus,
}: {
  orders: Order[];
  busy: boolean;
  changeStatus: (id: string, status: string) => Promise<void>;
}) {
  const transitions: Record<string, string[]> = {
    confirmed: ["packing", "cancelled"],
    packing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  return !orders.length ? (
    <div className="empty-table">
      <ShoppingBag size={28} strokeWidth={1} />
      <p>No orders on this shelf yet.</p>
    </div>
  ) : (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Placed</th>
            <th>Total</th>
            <th>Status</th>
            <th>Next step</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>
                <b>{o.id}</b>
                <small>
                  {o.items.reduce((s, i) => s + i.quantity, 0)} items
                </small>
              </td>
              <td>
                {o.customer}
                <small>{o.email}</small>
              </td>
              <td>{date(o.created_at)}</td>
              <td>{money(o.total)}</td>
              <td>
                <Status status={o.status} />
              </td>
              <td>
                {transitions[o.status]?.length ? (
                  <select
                    aria-label={`Update status for ${o.id}`}
                    value=""
                    disabled={busy}
                    onChange={(e) => {
                      if (e.target.value)
                        void changeStatus(o.id, e.target.value);
                    }}
                  >
                    <option value="">Choose next step</option>
                    {transitions[o.status].map((s) => (
                      <option key={s} value={s}>
                        {s === "cancelled" ? "Cancel order" : `Mark ${s}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="muted">Complete</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProductEditor({
  product,
  close,
  onSaved,
}: {
  product: Product | "new";
  close: () => void;
  onSaved: () => void;
}) {
  const p = product === "new" ? null : product;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useStore();
  return (
    <Modal title={p ? "Edit product" : "Create product"} close={close} wide>
      <span className="eyebrow">A GOOD ADDITION TO THE SHELF</span>
      <h2>{p ? "A little fine-tuning." : "Meet your next essential."}</h2>
      <form
        className="form-stack product-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const f = new FormData(e.currentTarget);
          const body = {
            name: f.get("name"),
            category: f.get("category"),
            description: f.get("description"),
            price: Math.round(Number(f.get("price")) * 100),
            compare_price: f.get("compare_price")
              ? Math.round(Number(f.get("compare_price")) * 100)
              : null,
            stock: Number(f.get("stock")),
            image: f.get("image"),
            badge: f.get("badge"),
            color: f.get("color"),
            sizes: String(f.get("sizes"))
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
            featured: f.get("featured") === "on",
          };
          try {
            await api(
              p ? `/admin/products/${p.id}` : "/admin/products",
              json(p ? "PUT" : "POST", body),
            );
            onSaved();
            toast(p ? "Product updated." : "A new essential is on the shelf.");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Product name
          <input
            name="name"
            defaultValue={p?.name}
            required
            minLength={3}
            maxLength={100}
            placeholder="e.g. Moraine Day Pack"
          />
        </label>
        <div className="form-two">
          <label>
            Category
            <select name="category" defaultValue={p?.category || "Packs"}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Colour
            <input
              name="color"
              defaultValue={p?.color}
              required
              minLength={2}
              maxLength={50}
              placeholder="e.g. Alpine green"
            />
          </label>
        </div>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={p?.description}
            required
            minLength={20}
            maxLength={3000}
            rows={3}
            placeholder="Tell the story of this piece of gear…"
          />
        </label>
        <div className="form-three">
          <label>
            Price (CAD)
            <input
              type="number"
              name="price"
              step="0.01"
              min="0.01"
              max="10000"
              defaultValue={p ? p.price / 100 : ""}
              required
            />
          </label>
          <label>
            Original price (optional)
            <input
              type="number"
              name="compare_price"
              step="0.01"
              min="0.01"
              max="10000"
              defaultValue={p?.compare_price ? p.compare_price / 100 : ""}
            />
          </label>
          <label>
            Stock quantity
            <input
              type="number"
              name="stock"
              step="1"
              min="0"
              max="100000"
              defaultValue={p?.stock ?? 10}
              required
            />
          </label>
        </div>
        <div className="form-two">
          <label>
            Sizes (separate with commas)
            <input
              name="sizes"
              defaultValue={p?.sizes.join(", ") || "One size"}
              required
              maxLength={400}
            />
            <small>For example: S, M, L, XL</small>
          </label>
          <label>
            Badge (optional)
            <input
              name="badge"
              defaultValue={p?.badge}
              maxLength={40}
              placeholder="e.g. New arrival"
            />
          </label>
        </div>
        <label>
          Product illustration
          <select name="image" defaultValue={p?.image || "/images/pack.svg"}>
            {[
              "pack",
              "summit-pack",
              "hip-pack",
              "boot",
              "runner",
              "jacket",
              "fleece",
              "pants",
              "tent",
              "sleeping-bag",
              "bottle",
              "mug",
              "beanie",
              "poles",
              "lantern",
              "cap",
            ].map((i) => (
              <option key={i} value={`/images/${i}.svg`}>
                {i.replaceAll("-", " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox-label">
          <input type="checkbox" name="featured" defaultChecked={p?.featured} />{" "}
          Feature this product in the collection
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-buttons">
          <button className="button primary" disabled={busy}>
            {busy ? "Saving…" : p ? "Save changes" : "Create product"}
          </button>
          <button className="button outline" type="button" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
