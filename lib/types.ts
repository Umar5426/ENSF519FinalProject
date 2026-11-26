export type User = {
  id: string;
  name: string;
  email: string;
  role: "customer" | "admin";
};
export type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  price: number;
  compare_price: number | null;
  stock: number;
  image: string;
  badge: string;
  color: string;
  sizes: string[];
  specs: Record<string, string>;
  featured: boolean;
  active: boolean;
  rating: number;
  review_count: number;
};
export type CartItem = {
  product_id: string;
  slug: string;
  name: string;
  size: string;
  quantity: number;
  price: number;
  image: string;
  color: string;
  stock: number;
  active: number;
};
export type Bag = { items: CartItem[]; subtotal: number; count: number };
export type Order = {
  id: string;
  user_id: string;
  status: string;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  coupon: string | null;
  created_at: string;
  items: Pick<
    CartItem,
    "product_id" | "name" | "size" | "price" | "quantity" | "image"
  >[];
  address?: {
    name: string;
    line1: string;
    city: string;
    province: string;
    postal_code: string;
  };
  events?: { status: string; created_at: string }[];
  customer?: string;
  email?: string;
};
export type Review = {
  id: string;
  user_id: string;
  name: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  created_at: string;
};
export const categories = [
  "Packs",
  "Footwear",
  "Apparel",
  "Camp & sleep",
  "Accessories",
];
export const money = (cents: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(
    cents / 100,
  );
export const date = (value: string) =>
  new Date(value).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
