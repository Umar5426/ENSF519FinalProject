from __future__ import annotations
import json
import logging
import os
import re
import secrets
import time
import uuid
from urllib.parse import urlparse
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from .database import DatabaseError, get_db
from .models import Register, Login, CartLine, CartUpdate, Checkout, Quote, Review, ProductInput, OrderStatus
from .security import hash_password, verify_password, digest

app = FastAPI(title="Northline Commerce API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
log = logging.getLogger("northline")
logging.basicConfig(level=logging.INFO, format="%(message)s")
PREFIX = "/api/v1"
COOKIE = "northline_session"
CATEGORIES = ["Packs", "Footwear", "Apparel", "Camp & sleep", "Accessories"]


@app.middleware("http")
async def request_context(request: Request, call_next):
    started = time.perf_counter()
    request_id = uuid.uuid4().hex
    request.state.request_id = request_id
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin:
        permitted = {request.headers.get("host", "")}
        if not os.getenv("VERCEL"):
            permitted.update({"localhost:3000", "127.0.0.1:3000"})
            if request.headers.get("x-forwarded-host"):
                permitted.add(request.headers["x-forwarded-host"])
        if os.getenv("SITE_URL"):
            permitted.add(urlparse(os.environ["SITE_URL"]).netloc)
        if urlparse(origin).netloc not in permitted:
            return JSONResponse({"detail": "This request origin is not allowed"}, status_code=403)
    response = await call_next(request)
    elapsed = round((time.perf_counter() - started) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    response.headers["Server-Timing"] = f"api;dur={elapsed}"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    log.info(json.dumps({"event": "http_request", "request_id": request_id, "method": request.method, "path": request.url.path, "status": response.status_code, "duration_ms": elapsed}))
    return response


@app.exception_handler(DatabaseError)
async def database_error(request: Request, error: DatabaseError):
    message = str(error)
    for code, detail in {
        "insufficient_stock": "Stock changed while you checked out. Please review your bag.",
        "product_changed": "A product changed. Please refresh your bag and try again.",
        "coupon_unavailable": "This offer is no longer available. Please review your total.",
    }.items():
        if code in message:
            return JSONResponse({"detail": detail}, status_code=409)
    log.error(json.dumps({"event": "database_error", "request_id": getattr(request.state, "request_id", ""), "error_type": type(error).__name__}))
    return JSONResponse({"detail": "The store database is temporarily unavailable. Please try again.", "request_id": getattr(request.state, "request_id", "")}, status_code=503)


def first(sql, params=()):
    rows = get_db().query(sql, params)
    return rows[0] if rows else None


def public_user(user):
    return {k: user[k] for k in ("id", "name", "email", "role")}


def current_user(request: Request):
    token = request.cookies.get(COOKIE)
    user = first("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?", (digest(token), int(time.time()))) if token else None
    if not user:
        raise HTTPException(401, "Sign in to continue")
    return user


def admin_user(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator access is required")
    return user


def rate_limit(request: Request, scope: str, limit=12):
    # Shared database counter also limits requests across serverless instances.
    peer = request.headers.get("x-vercel-forwarded-for", "").split(",")[0].strip() if os.getenv("VERCEL") else (request.client.host if request.client else "local")
    key = digest(scope + ":" + peer)
    now = int(time.time())
    row = first("""INSERT INTO rate_limits(key,attempts,reset_at) VALUES(?,1,?)
      ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset_at<? THEN 1 ELSE attempts+1 END,
      reset_at=CASE WHEN reset_at<? THEN ? ELSE reset_at END RETURNING attempts""", (key, now + 900, now, now, now + 900))
    if row["attempts"] > limit:
        raise HTTPException(429, "Too many attempts. Please try again in 15 minutes.")


def start_session(user, response, request):
    token = secrets.token_urlsafe(32)
    expires = int(time.time()) + 60 * 60 * 24 * 7
    get_db().query("DELETE FROM sessions WHERE expires_at<?", (int(time.time()),))
    get_db().query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)", (digest(token), user["id"], expires))
    response.set_cookie(COOKIE, token, max_age=604800, httponly=True, secure=bool(os.getenv("VERCEL")) or request.url.scheme == "https", samesite="lax", path="/")
    return public_user(user)


@app.get("/api/health")
def health():
    db = get_db()
    db.query("SELECT 1")
    return {"status": "ok", "service": "northline-api", "database": db.mode, "version": "1.0.0", "commit": os.getenv("VERCEL_GIT_COMMIT_SHA", "local")[:12]}


@app.get(PREFIX + "/auth/me")
def me(request: Request):
    try:
        return {"user": public_user(current_user(request))}
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return {"user": None}


@app.post(PREFIX + "/auth/register", status_code=201)
def register(data: Register, request: Request, response: Response):
    rate_limit(request, "register", 8)
    if first("SELECT id FROM users WHERE email=?", (data.email,)):
        raise HTTPException(409, "An account with this email already exists")
    ident = uuid.uuid4().hex
    try:
        get_db().query("INSERT INTO users(id,email,name,password_hash) VALUES(?,?,?,?)", (ident, data.email, data.name, hash_password(data.password)))
    except DatabaseError as exc:
        if "UNIQUE" in str(exc).upper():
            raise HTTPException(409, "An account with this email already exists") from exc
        raise
    user = first("SELECT * FROM users WHERE id=?", (ident,))
    return {"user": start_session(user, response, request)}


@app.post(PREFIX + "/auth/login")
def login(data: Login, request: Request, response: Response):
    rate_limit(request, "login")
    user = first("SELECT * FROM users WHERE email=?", (data.email,))
    # Run the KDF even for unknown emails to avoid a cheap account timing oracle.
    valid = verify_password(data.password, user["password_hash"]) if user else bool(hash_password(data.password)) and False
    if not valid:
        raise HTTPException(401, "Email or password is incorrect")
    return {"user": start_session(user, response, request)}


@app.post(PREFIX + "/auth/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        get_db().query("DELETE FROM sessions WHERE token_hash=?", (digest(token),))
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


PRODUCT_SELECT = """SELECT p.*, COALESCE(ROUND(AVG(r.rating),1),0) AS rating, COUNT(r.id) AS review_count
  FROM products p LEFT JOIN reviews r ON r.product_id=p.id"""


def serialize_product(row):
    return {**row, "sizes": json.loads(row["sizes"]), "specs": json.loads(row["specs"]), "featured": bool(row["featured"]), "active": bool(row["active"])}


@app.get(PREFIX + "/products")
def products(q: str = Query("", max_length=100), category: str = "", sort: str = "featured", min_price: int = Query(0, ge=0), max_price: int = Query(1_000_000, ge=0), sale: bool = False, limit: int = Query(24, ge=1, le=60), offset: int = Query(0, ge=0)):
    where, params = ["p.active=1", "p.price>=?", "p.price<=?"], [min_price, max_price]
    if q:
        where.append("(p.name LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\')")
        escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params.extend([f"%{escaped}%"] * 2)
    if category:
        where.append("p.category=?")
        params.append(category)
    if sale:
        where.append("p.compare_price>p.price")
    condition = " AND ".join(where)
    ordering = {"featured": "p.featured DESC,p.created_at,p.name", "price-asc": "p.price,p.name", "price-desc": "p.price DESC,p.name", "name": "p.name", "rating": "rating DESC,review_count DESC"}.get(sort)
    if not ordering:
        raise HTTPException(422, "Choose a valid sort order")
    total = first("SELECT COUNT(*) AS count FROM products p WHERE " + condition, params)["count"]
    rows = get_db().query(PRODUCT_SELECT + " WHERE " + condition + " GROUP BY p.id ORDER BY " + ordering + " LIMIT ? OFFSET ?", (*params, limit, offset))
    counts = get_db().query("SELECT category,COUNT(*) AS count FROM products WHERE active=1 GROUP BY category")
    return {"products": [serialize_product(r) for r in rows], "total": total, "categories": [{"name": c, "count": next((x["count"] for x in counts if x["category"] == c), 0)} for c in CATEGORIES]}


@app.get(PREFIX + "/products/{slug}")
def product_detail(slug: str):
    row = first(PRODUCT_SELECT + " WHERE p.slug=? AND p.active=1 GROUP BY p.id", (slug,))
    if not row:
        raise HTTPException(404, "This product could not be found")
    return {"product": serialize_product(row)}


def require_product(ident):
    row = first("SELECT * FROM products WHERE id=? AND active=1", (ident,))
    if not row:
        raise HTTPException(404, "This product is no longer available")
    return row


def cart_for(user_id):
    rows = get_db().query("""SELECT c.product_id,c.size,c.quantity,p.name,p.slug,p.price,p.image,p.color,p.stock,p.active
      FROM cart_items c JOIN products p ON p.id=c.product_id WHERE c.user_id=? ORDER BY p.name,c.size""", (user_id,))
    return {"items": rows, "subtotal": sum(x["price"] * x["quantity"] for x in rows), "count": sum(x["quantity"] for x in rows)}


@app.get(PREFIX + "/cart")
def cart(user=Depends(current_user)):
    return cart_for(user["id"])


@app.post(PREFIX + "/cart")
def add_to_cart(data: CartLine, user=Depends(current_user)):
    p = require_product(data.product_id)
    if data.size not in json.loads(p["sizes"]):
        raise HTTPException(422, "Choose an available size")
    total = first("SELECT COALESCE(SUM(quantity),0) AS quantity FROM cart_items WHERE user_id=? AND product_id=?", (user["id"], p["id"]))["quantity"]
    existing = first("SELECT quantity FROM cart_items WHERE user_id=? AND product_id=? AND size=?", (user["id"], p["id"], data.size))
    if total + data.quantity > p["stock"]:
        raise HTTPException(409, f"Only {p['stock']} available. Please reduce your quantity.")
    if (existing["quantity"] if existing else 0) + data.quantity > 20:
        raise HTTPException(422, "You can add up to 20 of each item")
    get_db().query("""INSERT INTO cart_items(user_id,product_id,size,quantity) VALUES(?,?,?,?)
      ON CONFLICT(user_id,product_id,size) DO UPDATE SET quantity=quantity+excluded.quantity""", (user["id"], p["id"], data.size, data.quantity))
    return cart_for(user["id"])


@app.patch(PREFIX + "/cart/{product_id}")
def update_cart(product_id: str, data: CartUpdate, size: str = Query(max_length=30), user=Depends(current_user)):
    p = require_product(product_id)
    others = first("SELECT COALESCE(SUM(quantity),0) AS quantity FROM cart_items WHERE user_id=? AND product_id=? AND size!=?", (user["id"], product_id, size))["quantity"]
    if data.quantity + others > p["stock"]:
        raise HTTPException(409, f"Only {p['stock']} available")
    rows = get_db().query("UPDATE cart_items SET quantity=? WHERE user_id=? AND product_id=? AND size=? RETURNING product_id", (data.quantity, user["id"], product_id, size))
    if not rows:
        raise HTTPException(404, "This item is not in your bag")
    return cart_for(user["id"])


@app.delete(PREFIX + "/cart/{product_id}")
def remove_cart(product_id: str, size: str = Query(max_length=30), user=Depends(current_user)):
    get_db().query("DELETE FROM cart_items WHERE user_id=? AND product_id=? AND size=?", (user["id"], product_id, size))
    return cart_for(user["id"])


@app.get(PREFIX + "/wishlist")
def wishlist(user=Depends(current_user)):
    rows = get_db().query(PRODUCT_SELECT + " JOIN wishlist w ON w.product_id=p.id WHERE w.user_id=? AND p.active=1 GROUP BY p.id", (user["id"],))
    return {"products": [serialize_product(r) for r in rows]}


@app.put(PREFIX + "/wishlist/{product_id}")
def save_product(product_id: str, user=Depends(current_user)):
    require_product(product_id)
    get_db().query("INSERT OR IGNORE INTO wishlist(user_id,product_id) VALUES(?,?)", (user["id"], product_id))
    return {"saved": True}


@app.delete(PREFIX + "/wishlist/{product_id}")
def unsave_product(product_id: str, user=Depends(current_user)):
    get_db().query("DELETE FROM wishlist WHERE user_id=? AND product_id=?", (user["id"], product_id))
    return {"saved": False}


def quote_for(user_id, shipping, coupon):
    bag = cart_for(user_id)
    if not bag["items"]:
        raise HTTPException(422, "Your bag is empty")
    if any(not p["active"] for p in bag["items"]):
        raise HTTPException(409, "Remove unavailable items before checking out")
    subtotal = bag["subtotal"]
    discount, code = 0, coupon.strip().upper()
    if code:
        offer = first("SELECT * FROM coupons WHERE code=? AND active=1 AND uses<max_uses", (code,))
        if not offer:
            raise HTTPException(422, "This offer code is not valid or has expired")
        if subtotal < offer["min_subtotal"]:
            raise HTTPException(422, f"This offer needs a subtotal of ${offer['min_subtotal']/100:.2f}")
        discount = (subtotal * offer["percent"] + 50) // 100
    delivery = 1995 if shipping == "express" else (0 if subtotal - discount >= 15000 else 995)
    tax = ((subtotal - discount) * 5 + 50) // 100
    return {"subtotal": subtotal, "discount": discount, "shipping": delivery, "tax": tax, "total": subtotal - discount + delivery + tax, "coupon": code or None, "items": bag["items"]}


@app.post(PREFIX + "/checkout/quote")
def quote(data: Quote, user=Depends(current_user)):
    values = quote_for(user["id"], data.shipping, data.coupon)
    return {k: v for k, v in values.items() if k != "items"}


def serialize_order(row, detail=False):
    order = {k: v for k, v in row.items() if k not in ("address_json", "items_json", "idempotency_key", "request_hash")}
    order["items"] = json.loads(row["items_json"])
    if detail:
        order["address"] = json.loads(row["address_json"])
        order["events"] = get_db().query("SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id", (row["id"],))
    return order


@app.post(PREFIX + "/checkout", status_code=201)
def checkout(data: Checkout, user=Depends(current_user)):
    request_hash = digest(json.dumps(data.model_dump(exclude={"idempotency_key"}), sort_keys=True))
    previous = first("SELECT * FROM orders WHERE user_id=? AND idempotency_key=?", (user["id"], data.idempotency_key))
    if previous:
        if previous["request_hash"] != request_hash:
            raise HTTPException(409, "This checkout reference was already used with different details")
        return {"order": serialize_order(previous, True)}
    values = quote_for(user["id"], data.shipping, data.coupon)
    ident = "NL-" + uuid.uuid4().hex[:12].upper()
    items = [{k: p[k] for k in ("product_id", "name", "size", "price", "quantity", "image")} for p in values["items"]]
    try:
        get_db().query("""INSERT INTO orders(id,user_id,idempotency_key,request_hash,subtotal,discount,shipping,tax,total,coupon,address_json,items_json)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""", (ident, user["id"], data.idempotency_key, request_hash, values["subtotal"], values["discount"], values["shipping"], values["tax"], values["total"], values["coupon"], json.dumps(data.address.model_dump()), json.dumps(items)))
    except DatabaseError:
        # A concurrent retry may have won the unique idempotency constraint.
        previous = first("SELECT * FROM orders WHERE user_id=? AND idempotency_key=?", (user["id"], data.idempotency_key))
        if previous and previous["request_hash"] == request_hash:
            return {"order": serialize_order(previous, True)}
        raise
    return {"order": serialize_order(first("SELECT * FROM orders WHERE id=?", (ident,)), True)}


@app.get(PREFIX + "/orders")
def orders(user=Depends(current_user)):
    return {"orders": [serialize_order(r) for r in get_db().query("SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC", (user["id"],))]}


@app.get(PREFIX + "/orders/{ident}")
def order_detail(ident: str, user=Depends(current_user)):
    row = first("SELECT * FROM orders WHERE id=? AND user_id=?", (ident, user["id"]))
    if not row:
        raise HTTPException(404, "This order could not be found")
    return {"order": serialize_order(row, True)}


@app.post(PREFIX + "/orders/{ident}/cancel")
def cancel_order(ident: str, user=Depends(current_user)):
    rows = get_db().query("UPDATE orders SET status='cancelled' WHERE id=? AND user_id=? AND status IN ('confirmed','packing') RETURNING id", (ident, user["id"]))
    if not rows:
        raise HTTPException(409, "Only confirmed or packing orders can be cancelled")
    return {"order": serialize_order(first("SELECT * FROM orders WHERE id=?", (ident,)), True)}


@app.get(PREFIX + "/products/{product_id}/reviews")
def reviews(product_id: str):
    rows = get_db().query("""SELECT r.*,u.name,EXISTS(SELECT 1 FROM order_items oi JOIN orders o ON o.id=oi.order_id
      WHERE o.user_id=r.user_id AND oi.product_id=r.product_id AND o.status!='cancelled') AS verified
      FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.product_id=? ORDER BY r.created_at DESC""", (product_id,))
    return {"reviews": rows}


@app.put(PREFIX + "/products/{product_id}/review")
def write_review(product_id: str, data: Review, user=Depends(current_user)):
    require_product(product_id)
    get_db().query("""INSERT INTO reviews(id,user_id,product_id,rating,title,body) VALUES(?,?,?,?,?,?)
      ON CONFLICT(user_id,product_id) DO UPDATE SET rating=excluded.rating,title=excluded.title,body=excluded.body""", (uuid.uuid4().hex, user["id"], product_id, data.rating, data.title, data.body))
    return {"ok": True}


@app.delete(PREFIX + "/products/{product_id}/review")
def delete_review(product_id: str, user=Depends(current_user)):
    get_db().query("DELETE FROM reviews WHERE product_id=? AND user_id=?", (product_id, user["id"]))
    return {"ok": True}


def audit(user, action, entity, details):
    get_db().query("INSERT INTO audit_log(actor_id,action,entity_id,details) VALUES(?,?,?,?)", (user["id"], action, entity, json.dumps(details)))


@app.get(PREFIX + "/admin/dashboard")
def dashboard(user=Depends(admin_user)):
    stats = first("SELECT COUNT(*) AS orders,COALESCE(SUM(CASE WHEN status!='cancelled' THEN total ELSE 0 END),0) AS revenue,COALESCE(SUM(CASE WHEN status IN ('confirmed','packing') THEN 1 ELSE 0 END),0) AS pending FROM orders")
    stats["customers"] = first("SELECT COUNT(*) AS total FROM users WHERE role='customer'")["total"]
    stats["low_stock"] = first("SELECT COUNT(*) AS total FROM products WHERE active=1 AND stock<10")["total"]
    stats["products"] = first("SELECT COUNT(*) AS total FROM products WHERE active=1")["total"]
    daily = get_db().query("SELECT substr(created_at,1,10) AS day,SUM(total) AS revenue,COUNT(*) AS orders FROM orders WHERE status!='cancelled' GROUP BY day ORDER BY day DESC LIMIT 14")
    return {"stats": stats, "daily": daily[::-1], "recent_orders": [serialize_order(r) for r in get_db().query("SELECT o.*,u.name AS customer,u.email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC LIMIT 100")], "audit": get_db().query("SELECT a.*,u.name AS actor FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 30")}


@app.get(PREFIX + "/admin/products")
def admin_products(user=Depends(admin_user)):
    return {"products": [serialize_product(r) for r in get_db().query(PRODUCT_SELECT + " GROUP BY p.id ORDER BY p.active DESC,p.name")]}


@app.post(PREFIX + "/admin/products", status_code=201)
def create_product(data: ProductInput, user=Depends(admin_user)):
    ident = re.sub(r"[^a-z0-9]+", "-", data.name.lower()).strip("-") + "-" + secrets.token_hex(3)
    get_db().query("""INSERT INTO products(id,slug,name,category,description,price,compare_price,stock,image,badge,color,sizes,featured)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""", (ident, ident, data.name, data.category, data.description, data.price, data.compare_price, data.stock, data.image, data.badge, data.color, json.dumps(data.sizes), int(data.featured)))
    audit(user, "product.created", ident, {"name": data.name})
    return {"product": serialize_product(first(PRODUCT_SELECT + " WHERE p.id=? GROUP BY p.id", (ident,)))}


@app.put(PREFIX + "/admin/products/{ident}")
def edit_product(ident: str, data: ProductInput, user=Depends(admin_user)):
    if not first("SELECT id FROM products WHERE id=?", (ident,)):
        raise HTTPException(404, "Product not found")
    get_db().query("""UPDATE products SET name=?,category=?,description=?,price=?,compare_price=?,stock=?,image=?,badge=?,color=?,sizes=?,featured=? WHERE id=?""", (data.name, data.category, data.description, data.price, data.compare_price, data.stock, data.image, data.badge, data.color, json.dumps(data.sizes), int(data.featured), ident))
    audit(user, "product.updated", ident, {"name": data.name, "stock": data.stock, "price": data.price})
    return {"product": serialize_product(first(PRODUCT_SELECT + " WHERE p.id=? GROUP BY p.id", (ident,)))}


@app.delete(PREFIX + "/admin/products/{ident}")
def archive_product(ident: str, user=Depends(admin_user)):
    rows = get_db().query("UPDATE products SET active=0 WHERE id=? AND active=1 RETURNING name", (ident,))
    if not rows:
        raise HTTPException(404, "Active product not found")
    audit(user, "product.archived", ident, {"name": rows[0]["name"]})
    return {"ok": True}


@app.post(PREFIX + "/admin/products/{ident}/restore")
def restore_product(ident: str, user=Depends(admin_user)):
    rows = get_db().query("UPDATE products SET active=1 WHERE id=? AND active=0 RETURNING name", (ident,))
    if not rows:
        raise HTTPException(404, "Archived product not found")
    audit(user, "product.restored", ident, {"name": rows[0]["name"]})
    return {"ok": True}


@app.patch(PREFIX + "/admin/orders/{ident}")
def update_status(ident: str, data: OrderStatus, user=Depends(admin_user)):
    row = first("SELECT status FROM orders WHERE id=?", (ident,))
    if not row:
        raise HTTPException(404, "Order not found")
    allowed = {"confirmed": {"packing", "cancelled"}, "packing": {"shipped", "cancelled"}, "shipped": {"delivered"}, "delivered": set(), "cancelled": set()}
    if data.status not in allowed[row["status"]]:
        raise HTTPException(409, f"Cannot move an order from {row['status']} to {data.status}")
    updated = get_db().query("UPDATE orders SET status=? WHERE id=? AND status=? RETURNING id", (data.status, ident, row["status"]))
    if not updated:
        raise HTTPException(409, "The order changed. Refresh and try again.")
    audit(user, "order.status_changed", ident, {"from": row["status"], "to": data.status})
    return {"order": serialize_order(first("SELECT * FROM orders WHERE id=?", (ident,)), True)}
