"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Mountain,
  Search,
  UserRound,
  ShoppingBag,
  Heart,
  Menu,
  X,
  Plus,
  Minus,
  Trash2,
  Truck,
  ShieldCheck,
  PackageCheck,
  Instagram,
  ChevronDown,
  LogOut,
} from "lucide-react";
import { useStore, Modal } from "./store-provider";
import { money } from "@/lib/types";

export function Header() {
  const store = useStore();
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [search, setSearch] = useState(false);
  return (
    <>
      <div className="announcement">
        <span>Good gear. Great outdoors.</span>
        <span>
          Free standard shipping on orders $150+ <Truck size={15} />
        </span>
        <span>Designed for the way out.</span>
      </div>
      <header className="header">
        <div className="header-inner">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <Link href="/" className="brand" aria-label="Northline home">
            <Mountain size={33} strokeWidth={1.65} />
            <span>
              NORTHLINE<small>SUPPLY CO.</small>
            </span>
          </Link>
          <nav className="desktop-nav" aria-label="Main navigation">
            <Link className={path === "/shop" ? "active" : ""} href="/shop">
              Shop all <ChevronDown size={13} />
            </Link>
            <Link href="/shop?category=Packs">Packs</Link>
            <Link href="/shop?category=Apparel">Apparel</Link>
            <Link href="/story">Our story</Link>
            <Link href="/shop?sale=true" className="sale-link">
              The good finds
            </Link>
          </nav>
          <div className="header-actions">
            <button
              className="icon-button"
              aria-label="Search products"
              onClick={() => setSearch(true)}
            >
              <Search size={21} />
            </button>
            <Link
              className="icon-button wishlist-link"
              aria-label="Saved gear"
              href="/wishlist"
            >
              <Heart size={21} />
            </Link>
            <div className="account-wrap">
              <button
                className="icon-button"
                aria-label={store.user ? "Account menu" : "Sign in"}
                aria-expanded={account}
                onClick={() =>
                  store.user ? setAccount(!account) : store.setAuthOpen(true)
                }
              >
                <UserRound size={21} />
              </button>
              {account && store.user && (
                <div className="account-dropdown">
                  <small>
                    HELLO, {store.user.name.split(" ")[0].toUpperCase()}
                  </small>
                  <Link href="/account" onClick={() => setAccount(false)}>
                    Your orders
                  </Link>
                  <Link href="/wishlist" onClick={() => setAccount(false)}>
                    Saved gear
                  </Link>
                  {store.user.role === "admin" && (
                    <Link href="/admin" onClick={() => setAccount(false)}>
                      Store dashboard
                    </Link>
                  )}
                  <button
                    onClick={async () => {
                      await store.signOut();
                      setAccount(false);
                      router.push("/");
                    }}
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
            <button
              className="bag-button"
              aria-label={`Shopping bag, ${store.bag.count} items`}
              onClick={() => store.setBagOpen(true)}
            >
              <ShoppingBag size={20} />
              <span className="bag-text">Bag</span>
              <span className="bag-count">{store.bag.count}</span>
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <Modal title="Navigation" close={() => setMenu(false)}>
          <div className="mobile-links">
            {[
              ["Shop all", "/shop"],
              ["Packs", "/shop?category=Packs"],
              ["Apparel", "/shop?category=Apparel"],
              ["Footwear", "/shop?category=Footwear"],
              ["Camp & sleep", "/shop?category=Camp%20%26%20sleep"],
              ["Our story", "/story"],
            ].map(([label, href]) => (
              <Link href={href} key={label} onClick={() => setMenu(false)}>
                {label}
              </Link>
            ))}
          </div>
        </Modal>
      )}
      {search && (
        <Modal title="Search the store" close={() => setSearch(false)}>
          <span className="eyebrow">FIND YOUR NEXT ESSENTIAL</span>
          <h2>What’s on your packing list?</h2>
          <form
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
              const q = String(new FormData(e.currentTarget).get("q") || "");
              setSearch(false);
              router.push(`/shop?q=${encodeURIComponent(q)}`);
            }}
          >
            <input
              name="q"
              placeholder="Try a pack, a shell, a trail shoe…"
              aria-label="Search products"
              maxLength={100}
              required
            />
            <button className="button primary">
              <Search size={19} /> Search
            </button>
          </form>
          <p className="muted">
            A little inspiration: Ridgeline, merino, camp.
          </p>
        </Modal>
      )}
      <BagDrawer />
    </>
  );
}

function BagDrawer() {
  const {
    bag,
    user,
    bagOpen,
    setBagOpen,
    updateItem,
    removeItem,
    setAuthOpen,
    toast,
    loading,
  } = useStore();
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  if (!bagOpen) return null;
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Your shopping bag" close={() => setBagOpen(false)} wide>
      <div className="bag-drawer">
        <span className="eyebrow">READY WHEN YOU ARE</span>
        <h2>
          Your bag <span className="muted">({bag.count})</span>
        </h2>
        {!bag.items.length ? (
          <div className="empty-state">
            <ShoppingBag size={52} strokeWidth={1} />
            <h3>A little room for adventure.</h3>
            <p>Find your next favourite piece of gear.</p>
            <Link
              href="/shop"
              className="button primary"
              onClick={() => setBagOpen(false)}
            >
              Explore the collection
            </Link>
          </div>
        ) : (
          <>
            <div className="shipping-progress">
              <p>
                {bag.subtotal >= 15000
                  ? "Your bag qualifies for free standard shipping."
                  : `You’re ${money(15000 - bag.subtotal)} away from free standard shipping.`}
              </p>
              <div>
                <span
                  style={{ width: `${Math.min(100, bag.subtotal / 150)}%` }}
                />
              </div>
            </div>
            <div className="bag-items">
              {bag.items.map((item) => (
                <div className="bag-item" key={item.product_id + item.size}>
                  <Link
                    href={`/products?slug=${encodeURIComponent(item.slug)}`}
                    onClick={() => setBagOpen(false)}
                  >
                    <img src={item.image} alt={item.name} />
                  </Link>
                  <div>
                    <Link
                      href={`/products?slug=${encodeURIComponent(item.slug)}`}
                      onClick={() => setBagOpen(false)}
                      className="item-name"
                    >
                      {item.name}
                    </Link>
                    <p>
                      {item.color} · {item.size}
                    </p>
                    <div className="quantity-control">
                      <button
                        aria-label={`Decrease ${item.name} quantity`}
                        disabled={busy || item.quantity <= 1}
                        onClick={() =>
                          void act(() => updateItem(item, item.quantity - 1))
                        }
                      >
                        <Minus size={14} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        aria-label={`Increase ${item.name} quantity`}
                        disabled={
                          busy || item.quantity >= Math.min(20, item.stock)
                        }
                        onClick={() =>
                          void act(() => updateItem(item, item.quantity + 1))
                        }
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    {!item.active && (
                      <small className="form-error">
                        No longer available. Please remove.
                      </small>
                    )}
                  </div>
                  <div className="bag-item-end">
                    <b>{money(item.price * item.quantity)}</b>
                    <button
                      className="icon-button"
                      aria-label={`Remove ${item.name}`}
                      disabled={busy}
                      onClick={() => void act(() => removeItem(item))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="bag-total">
              <span>Subtotal</span>
              <strong>{money(bag.subtotal)}</strong>
            </div>
            <p className="muted small">
              Shipping and demo tax are calculated at checkout.
            </p>
            <button
              className="button primary full"
              disabled={busy || loading}
              onClick={() => {
                setBagOpen(false);
                router.push("/checkout");
              }}
            >
              Continue to checkout
            </button>
            <p className="bag-note">
              <ShieldCheck size={15} />{" "}
              {user
                ? "Your bag is saved to your account."
                : "Sign in at checkout to save your order."}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

export function Benefits() {
  return (
    <div className="benefits container">
      {[
        [Truck, "A good delivery", "Free standard shipping over $150"],
        [
          PackageCheck,
          "Built to go the distance",
          "Thoughtful gear, made for real life",
        ],
        [ShieldCheck, "Room to change your mind", "30-day return policy"],
      ].map(([Icon, title, text]) => {
        const ItemIcon = Icon as typeof Truck;
        return (
          <div key={String(title)}>
            <ItemIcon size={26} strokeWidth={1.4} />
            <span>
              <b>{String(title)}</b>
              <small>{String(text)}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Link href="/" className="brand">
            <Mountain size={35} strokeWidth={1.5} />
            <span>
              NORTHLINE<small>SUPPLY CO.</small>
            </span>
          </Link>
          <p>
            Good gear for getting out there.
            <br />A little closer to the things that matter.
          </p>
          <span className="footer-location">CALGARY, ALBERTA · CANADA</span>
        </div>
        <div>
          <h3>Find your way</h3>
          <Link href="/shop">Shop the collection</Link>
          <Link href="/shop?category=Packs">Packs & bags</Link>
          <Link href="/shop?category=Camp%20%26%20sleep">Camp & sleep</Link>
          <Link href="/shop?sale=true">The good finds</Link>
        </div>
        <div>
          <h3>Make yourself at home</h3>
          <Link href="/account">Your orders</Link>
          <Link href="/wishlist">Saved gear</Link>
          <Link href="/story">Our story</Link>
          <Link href="/help">Shipping & returns</Link>
        </div>
        <div className="footer-callout">
          <span className="eyebrow">A LITTLE LESS SCREEN TIME.</span>
          <h3>
            A little more
            <br />
            outside time.
          </h3>
          <Link href="/shop" className="button light">
            Find your next essential
          </Link>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Northline Supply Co.</span>
        <span>Academic demo store · No real payments</span>
        <span>CAD $ · English</span>
      </div>
    </footer>
  );
}
