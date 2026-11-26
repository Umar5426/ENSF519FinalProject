PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_setup (
  token_hash TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  expires_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS consume_admin_setup AFTER INSERT ON users
WHEN NEW.role='admin'
BEGIN
  DELETE FROM admin_setup WHERE email=NEW.email;
END;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL,
  description TEXT NOT NULL, price INTEGER NOT NULL CHECK(price > 0),
  compare_price INTEGER, stock INTEGER NOT NULL CHECK(stock >= 0),
  image TEXT NOT NULL, badge TEXT NOT NULL DEFAULT '', color TEXT NOT NULL,
  sizes TEXT NOT NULL DEFAULT '["One size"]', specs TEXT NOT NULL DEFAULT '{}',
  featured INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS products_category ON products(category, active);
CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id), size TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 20),
  PRIMARY KEY(user_id, product_id, size)
);
CREATE TABLE IF NOT EXISTS wishlist (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id), PRIMARY KEY(user_id,product_id)
);
CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY COLLATE NOCASE,
  percent INTEGER NOT NULL CHECK(percent BETWEEN 1 AND 50),
  min_subtotal INTEGER NOT NULL DEFAULT 0, max_uses INTEGER NOT NULL DEFAULT 500,
  uses INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  idempotency_key TEXT NOT NULL, request_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','packing','shipped','delivered','cancelled')),
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, shipping INTEGER NOT NULL,
  tax INTEGER NOT NULL, total INTEGER NOT NULL, coupon TEXT,
  address_json TEXT NOT NULL, items_json TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id,idempotency_key),
  CHECK(total = subtotal - discount + shipping + tax AND total >= 0)
);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders(id), product_id TEXT NOT NULL REFERENCES products(id),
  name TEXT NOT NULL, size TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL,
  image TEXT NOT NULL, PRIMARY KEY(order_id,product_id,size)
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES orders(id),
  status TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  product_id TEXT NOT NULL REFERENCES products(id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  title TEXT NOT NULL, body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id,product_id)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL, entity_id TEXT NOT NULL, details TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset_at INTEGER NOT NULL
);

-- A single INSERT is the transaction boundary on SQLite, Turso and D1.
-- Triggers validate inventory, snapshot prices, consume coupons and create items
-- atomically, including when two function instances check out concurrently.
CREATE TRIGGER IF NOT EXISTS validate_checkout BEFORE INSERT ON orders
BEGIN
  SELECT CASE WHEN json_array_length(NEW.items_json) = 0 THEN RAISE(ABORT,'empty_cart') END;
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM json_each(NEW.items_json) i
    LEFT JOIN products p ON p.id = json_extract(i.value,'$.product_id')
    WHERE p.id IS NULL OR p.active = 0 OR p.price != json_extract(i.value,'$.price')
  ) THEN RAISE(ABORT,'product_changed') END;
  SELECT CASE WHEN EXISTS (
    SELECT p.id FROM products p JOIN json_each(NEW.items_json) i
    ON p.id = json_extract(i.value,'$.product_id')
    GROUP BY p.id HAVING p.stock < SUM(json_extract(i.value,'$.quantity'))
  ) THEN RAISE(ABORT,'insufficient_stock') END;
  SELECT CASE WHEN NEW.coupon IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM coupons WHERE code = NEW.coupon AND active = 1
    AND uses < max_uses AND NEW.subtotal >= min_subtotal
    AND NEW.discount = (NEW.subtotal * percent + 50) / 100
  ) THEN RAISE(ABORT,'coupon_unavailable') END;
END;
CREATE TRIGGER IF NOT EXISTS complete_checkout AFTER INSERT ON orders
BEGIN
  INSERT INTO order_items(order_id,product_id,name,size,price,quantity,image)
  SELECT NEW.id, json_extract(value,'$.product_id'), json_extract(value,'$.name'),
  json_extract(value,'$.size'), json_extract(value,'$.price'),
  json_extract(value,'$.quantity'), json_extract(value,'$.image') FROM json_each(NEW.items_json);
  UPDATE products SET stock = stock - (
    SELECT SUM(json_extract(value,'$.quantity')) FROM json_each(NEW.items_json)
    WHERE json_extract(value,'$.product_id') = products.id
  ) WHERE id IN (SELECT json_extract(value,'$.product_id') FROM json_each(NEW.items_json));
  UPDATE coupons SET uses = uses + 1 WHERE code = NEW.coupon;
  DELETE FROM cart_items WHERE user_id = NEW.user_id;
  INSERT INTO order_events(order_id,status) VALUES(NEW.id,NEW.status);
END;
CREATE TRIGGER IF NOT EXISTS track_order_status AFTER UPDATE OF status ON orders
WHEN OLD.status != NEW.status
BEGIN
  INSERT INTO order_events(order_id,status) VALUES(NEW.id,NEW.status);
  UPDATE products SET stock = stock + (
    SELECT SUM(quantity) FROM order_items WHERE order_id = NEW.id AND product_id = products.id
  ) WHERE NEW.status = 'cancelled' AND id IN (
    SELECT product_id FROM order_items WHERE order_id = NEW.id
  );
  UPDATE coupons SET uses = MAX(uses - 1, 0) WHERE NEW.status = 'cancelled' AND code = NEW.coupon;
END;
INSERT OR IGNORE INTO coupons(code,percent,min_subtotal) VALUES('TRAIL10',10,5000);
