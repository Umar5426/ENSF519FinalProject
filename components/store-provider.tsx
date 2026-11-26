"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { api, json } from "@/lib/api";
import type { Bag, CartItem, Product, User } from "@/lib/types";
import { Check, X, LoaderCircle } from "lucide-react";

const EMPTY: Bag = { items: [], subtotal: 0, count: 0 };
function summarize(items: CartItem[]): Bag {
  return {
    items,
    subtotal: items.reduce((s, i) => s + i.price * i.quantity, 0),
    count: items.reduce((s, i) => s + i.quantity, 0),
  };
}
type Store = {
  user: User | null;
  loading: boolean;
  bag: Bag;
  saved: Product[];
  bagOpen: boolean;
  setBagOpen: (value: boolean) => void;
  setAuthOpen: (value: boolean) => void;
  signIn: (
    data: { email: string; password: string; name?: string },
    register: boolean,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  addItem: (
    product: Product,
    size?: string,
    quantity?: number,
  ) => Promise<void>;
  updateItem: (item: CartItem, quantity: number) => Promise<void>;
  removeItem: (item: CartItem) => Promise<void>;
  toggleSaved: (product: Product) => Promise<void>;
  refreshBag: () => Promise<void>;
  toast: (message: string, error?: boolean) => void;
};
const Context = createContext<Store | null>(null);
export function useStore() {
  const value = useContext(Context);
  if (!value) throw new Error("Store provider missing");
  return value;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [bag, setBag] = useState<Bag>(EMPTY);
  const [saved, setSaved] = useState<Product[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [notice, setNotice] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toast = useCallback((message: string, error = false) => {
    setNotice({ message, error });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 4500);
  }, []);
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const { user: current } = await api<{ user: User | null }>("/auth/me");
        if (cancelled) return;
        setUser(current);
        if (current) {
          const [cart, wish] = await Promise.all([
            api<Bag>("/cart"),
            api<{ products: Product[] }>("/wishlist"),
          ]);
          if (!cancelled) {
            setBag(cart);
            setSaved(wish.products);
          }
        } else {
          try {
            const guest = JSON.parse(
              localStorage.getItem("northline-bag") || "[]",
            );
            if (Array.isArray(guest) && !cancelled)
              setBag(
                summarize(
                  guest.filter(
                    (i) =>
                      i.product_id &&
                      Number.isInteger(i.quantity) &&
                      i.quantity > 0 &&
                      i.quantity <= 20,
                  ),
                ),
              );
          } catch {
            /* a malformed saved bag is discarded */
          }
        }
      } catch (e) {
        if (!cancelled) toast((e as Error).message, true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [toast]);
  useEffect(() => {
    if (!user && !loading)
      localStorage.setItem("northline-bag", JSON.stringify(bag.items));
  }, [bag, user, loading]);
  const refreshBag = async () => {
    if (user) setBag(await api<Bag>("/cart"));
  };
  const signIn: Store["signIn"] = async (data, register) => {
    const { user: next } = await api<{ user: User }>(
      `/auth/${register ? "register" : "login"}`,
      json("POST", data),
    );
    const guest = !user ? bag.items : [];
    setUser(next);
    const failed: CartItem[] = [];
    for (const item of guest) {
      try {
        await api(
          "/cart",
          json("POST", {
            product_id: item.product_id,
            size: item.size,
            quantity: item.quantity,
          }),
        );
      } catch {
        failed.push(item);
      }
    }
    const [cart, wish] = await Promise.all([
      api<Bag>("/cart"),
      api<{ products: Product[] }>("/wishlist"),
    ]);
    setBag(cart);
    setSaved(wish.products);
    localStorage.removeItem("northline-bag");
    setAuthOpen(false);
    toast(
      failed.length
        ? `${failed.length} unavailable item(s) could not be added. Please review your bag.`
        : `Welcome${register ? " to Northline" : " back"}, ${next.name.split(" ")[0]}.`,
      failed.length > 0,
    );
  };
  const signOut = async () => {
    await api("/auth/logout", json("POST"));
    setUser(null);
    setBag(EMPTY);
    setSaved([]);
    toast("You’re signed out.");
  };
  const addItem: Store["addItem"] = async (
    product,
    size = product.sizes[0],
    quantity = 1,
  ) => {
    if (loading) return;
    if (!product.stock) {
      toast("This item is currently out of stock.", true);
      return;
    }
    if (user)
      setBag(
        await api<Bag>(
          "/cart",
          json("POST", { product_id: product.id, size, quantity }),
        ),
      );
    else {
      const total = bag.items
        .filter((i) => i.product_id === product.id)
        .reduce((s, i) => s + i.quantity, 0);
      const existing = bag.items.find(
        (i) => i.product_id === product.id && i.size === size,
      );
      if (
        total + quantity > product.stock ||
        (existing?.quantity || 0) + quantity > 20
      )
        throw new Error(
          "Please reduce the quantity. Stock or item limit reached.",
        );
      const items = existing
        ? bag.items.map((i) =>
            i === existing ? { ...i, quantity: i.quantity + quantity } : i,
          )
        : [
            ...bag.items,
            {
              product_id: product.id,
              slug: product.slug,
              name: product.name,
              size,
              quantity,
              price: product.price,
              image: product.image,
              color: product.color,
              stock: product.stock,
              active: 1,
            },
          ];
      setBag(summarize(items));
    }
    setBagOpen(true);
  };
  const updateItem: Store["updateItem"] = async (item, quantity) => {
    if (quantity < 1 || quantity > 20 || quantity > item.stock) return;
    if (user)
      setBag(
        await api<Bag>(
          `/cart/${item.product_id}?size=${encodeURIComponent(item.size)}`,
          json("PATCH", { quantity }),
        ),
      );
    else
      setBag(
        summarize(
          bag.items.map((i) =>
            i.product_id === item.product_id && i.size === item.size
              ? { ...i, quantity }
              : i,
          ),
        ),
      );
  };
  const removeItem: Store["removeItem"] = async (item) => {
    if (user)
      setBag(
        await api<Bag>(
          `/cart/${item.product_id}?size=${encodeURIComponent(item.size)}`,
          json("DELETE"),
        ),
      );
    else
      setBag(
        summarize(
          bag.items.filter(
            (i) => !(i.product_id === item.product_id && i.size === item.size),
          ),
        ),
      );
  };
  const toggleSaved: Store["toggleSaved"] = async (product) => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const exists = saved.some((p) => p.id === product.id);
    await api(`/wishlist/${product.id}`, json(exists ? "DELETE" : "PUT"));
    setSaved(
      exists ? saved.filter((p) => p.id !== product.id) : [...saved, product],
    );
    toast(
      exists ? "Removed from your saved gear." : "Added to your saved gear.",
    );
  };
  return (
    <Context.Provider
      value={{
        user,
        loading,
        bag,
        saved,
        bagOpen,
        setBagOpen,
        setAuthOpen,
        signIn,
        signOut,
        addItem,
        updateItem,
        removeItem,
        toggleSaved,
        refreshBag,
        toast,
      }}
    >
      {children}
      {authOpen && (
        <AuthModal close={() => setAuthOpen(false)} signIn={signIn} />
      )}
      {notice && (
        <div
          className={`toast ${notice.error ? "error" : ""}`}
          role={notice.error ? "alert" : "status"}
        >
          {notice.error ? <X size={18} /> : <Check size={18} />}{" "}
          {notice.message}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}

export function Modal({
  children,
  title,
  close,
  wide = false,
}: {
  children: ReactNode;
  title: string;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const before = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current
      ?.querySelector<HTMLElement>("input,button,select,textarea,a[href]")
      ?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const nodes = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            "input:not([disabled]),button:not([disabled]),select,textarea,a[href]",
          ) || [],
        );
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      before?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <button
          className="modal-close icon-button"
          onClick={close}
          aria-label="Close dialog"
        >
          <X />
        </button>
        {children}
      </div>
    </div>
  );
}

function AuthModal({
  close,
  signIn,
}: {
  close: () => void;
  signIn: Store["signIn"];
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title={register ? "Create an account" : "Sign in"} close={close}>
      <span className="eyebrow">A LITTLE FURTHER, TOGETHER</span>
      <h2>{register ? "Make yourself at home." : "Good to have you back."}</h2>
      <p className="muted">
        Save your favourite gear and keep every adventure in one place.
      </p>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const form = new FormData(e.currentTarget);
          try {
            await signIn(
              {
                email: String(form.get("email")),
                password: String(form.get("password")),
                ...(register ? { name: String(form.get("name")) } : {}),
              },
              register,
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {register && (
          <label>
            Full name
            <input
              name="name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={80}
              placeholder="Your name"
            />
          </label>
        )}
        <label>
          Email address
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@example.com"
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            required
            minLength={8}
            maxLength={128}
            pattern={register ? "(?=.*[A-Za-z])(?=.*[0-9]).{8,}" : undefined}
            title="At least 8 characters, including a letter and a number"
            placeholder="Your password"
          />
          {register && (
            <small>8+ characters, including a letter and a number.</small>
          )}
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full" disabled={busy}>
          {busy ? (
            <LoaderCircle className="spin" size={18} />
          ) : register ? (
            "Create account"
          ) : (
            "Sign in"
          )}
        </button>
      </form>
      <p className="auth-switch">
        {register ? "Already part of the journey?" : "New around here?"}{" "}
        <button
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register ? "Sign in" : "Create an account"}
        </button>
      </p>
    </Modal>
  );
}
