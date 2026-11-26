"""Integration tests exercise real HTTP endpoints and SQLite transactions."""
import concurrent.futures
import json
import os
import tempfile
import time
from backend.security import digest
import unittest
import uuid
from fastapi.testclient import TestClient
from backend.main import app
from backend.database import get_db, _database

ADDRESS = {"name": "Demo Customer", "line1": "123 Trail Avenue", "city": "Calgary", "province": "AB", "postal_code": "T2P 1J9"}
PRODUCT = {"name": "Demo Day Pack", "category": "Packs", "description": "A compact, weather-resistant pack for your next day outside.", "price": 5900, "stock": 12, "color": "Pine", "sizes": ["One size"]}


class CommerceTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.previous = os.environ.get("DATABASE_PATH")
        os.environ["DATABASE_PATH"] = self.directory.name + "/test.sqlite3"
        self.client = TestClient(app)
        self.db = get_db()
        self.client.post("/api/v1/auth/register", json={"name": "Demo Customer", "email": "customer@example.com", "password": "TrailTest2026"})
        self.user_id = self.client.get("/api/v1/auth/me").json()["user"]["id"]

    def tearDown(self):
        self.client.close()
        _database.cache_clear()
        if self.previous is None:
            os.environ.pop("DATABASE_PATH", None)
        else:
            os.environ["DATABASE_PATH"] = self.previous
        self.directory.cleanup()

    def add(self, client=None, product="ridgeline-35", size="One size", quantity=1):
        return (client or self.client).post("/api/v1/cart", json={"product_id": product, "size": size, "quantity": quantity})

    def checkout(self, client=None, key=None, **kwargs):
        return (client or self.client).post("/api/v1/checkout", json={"address": ADDRESS, "idempotency_key": key or str(uuid.uuid4()), **kwargs})

    def admin(self):
        self.db.query("UPDATE users SET role='admin' WHERE id=?", (self.user_id,))

    def test_register_login_logout_and_cookie(self):
        me = self.client.get("/api/v1/auth/me")
        self.assertEqual(me.json()["user"]["email"], "customer@example.com")
        self.assertNotIn("password_hash", me.text)
        self.client.post("/api/v1/auth/logout")
        self.assertEqual(self.client.get("/api/v1/cart").status_code, 401)
        bad = self.client.post("/api/v1/auth/login", json={"email": "customer@example.com", "password": "wrongPassword1"})
        self.assertEqual(bad.status_code, 401)
        good = self.client.post("/api/v1/auth/login", json={"email": "CUSTOMER@example.com", "password": "TrailTest2026"})
        self.assertEqual(good.status_code, 200)
        self.assertIn("HttpOnly", good.headers["set-cookie"])
        self.assertIn("SameSite=lax", good.headers["set-cookie"])

    def test_registration_validation_and_role_escalation(self):
        for body in [
            {"name": "X", "email": "invalid", "password": "abc"},
            {"name": "Test User", "email": "new@example.com", "password": "longpassword"},
            {"name": "Test User", "email": "new@example.com", "password": "SecurePass1", "role": "admin"},
        ]:
            self.assertEqual(self.client.post("/api/v1/auth/register", json=body).status_code, 422)
        duplicate = self.client.post("/api/v1/auth/register", json={"name":"Another User","email":"customer@example.com","password":"SecurePass1"})
        self.assertEqual(duplicate.status_code, 409)

    def test_catalog_filter_sort_pagination_and_search_escaping(self):
        result = self.client.get("/api/v1/products?category=Packs&sort=price-asc&limit=2").json()
        self.assertEqual(result["total"], 3)
        self.assertEqual(len(result["products"]), 2)
        self.assertLessEqual(result["products"][0]["price"], result["products"][1]["price"])
        self.assertEqual(self.client.get("/api/v1/products", params={"q":"%' OR 1=1 --"}).json()["total"], 0)
        self.assertEqual(self.client.get("/api/v1/products?sort=DROP_TABLE").status_code, 422)
        self.assertEqual(self.client.get("/api/v1/products?limit=500").status_code, 422)
        sale = self.client.get("/api/v1/products?sale=true").json()["products"]
        self.assertTrue(all(p["compare_price"] > p["price"] for p in sale))

    def test_cart_create_update_delete_persists_after_login(self):
        self.assertEqual(self.add(quantity=2).json()["count"], 2)
        path = "/api/v1/cart/ridgeline-35?size=One%20size"
        self.assertEqual(self.client.patch(path,json={"quantity":3}).json()["count"], 3)
        self.client.post("/api/v1/auth/logout")
        self.client.post("/api/v1/auth/login",json={"email":"customer@example.com","password":"TrailTest2026"})
        self.assertEqual(self.client.get("/api/v1/cart").json()["count"], 3)
        self.assertEqual(self.client.delete(path).json()["count"], 0)
        self.assertEqual(self.db.query("SELECT * FROM cart_items"), [])

    def test_cart_rejects_invalid_sizes_quantities_and_stock(self):
        self.assertEqual(self.add(size="XXXL").status_code, 422)
        self.assertEqual(self.add(quantity=0).status_code, 422)
        self.assertEqual(self.add(quantity=1.5).status_code, 422)
        self.assertEqual(self.add(quantity=21).status_code, 422)
        self.assertEqual(self.add(product="basecamp-tent",size="2 person",quantity=9).status_code, 409)
        self.db.query("UPDATE products SET stock=1 WHERE id='alpine-shell'")
        self.assertEqual(self.add(product="alpine-shell",size="M").status_code, 200)
        self.assertEqual(self.add(product="alpine-shell",size="L").status_code, 409)

    def test_checkout_calculates_authoritative_totals_and_consumes_stock(self):
        self.add()
        quote = self.client.post("/api/v1/checkout/quote",json={"coupon":"trail10"}).json()
        self.assertEqual(quote["subtotal"],16900)
        self.assertEqual(quote["discount"],1690)
        self.assertEqual(quote["tax"],761)
        self.assertEqual(quote["shipping"],0)
        self.assertEqual(quote["total"],15971)
        response = self.checkout(coupon="TRAIL10")
        self.assertEqual(response.status_code,201,response.text)
        order = response.json()["order"]
        self.assertEqual(order["total"],15971)
        self.assertEqual(order["items"][0]["price"],16900)
        self.assertEqual(self.db.query("SELECT stock FROM products WHERE id='ridgeline-35'")[0]["stock"],23)
        self.assertEqual(self.client.get("/api/v1/cart").json()["count"],0)
        self.assertEqual(self.db.query("SELECT uses FROM coupons WHERE code='TRAIL10'")[0]["uses"],1)
        self.assertEqual(len(self.db.query("SELECT * FROM order_items")),1)

    def test_checkout_rejects_client_prices_and_invalid_address(self):
        self.add()
        self.assertEqual(self.checkout(total=1).status_code,422)
        address = {**ADDRESS,"postal_code":"12345"}
        self.assertEqual(self.client.post("/api/v1/checkout",json={"address":address,"idempotency_key":str(uuid.uuid4())}).status_code,422)
        self.assertEqual(self.db.query("SELECT * FROM orders"),[])

    def test_idempotent_checkout_does_not_double_charge_or_decrement(self):
        self.add()
        key = str(uuid.uuid4())
        one, two = self.checkout(key=key), self.checkout(key=key)
        self.assertEqual(one.status_code,201)
        self.assertEqual(two.status_code,201)
        self.assertEqual(one.json()["order"]["id"],two.json()["order"]["id"])
        self.assertEqual(len(self.db.query("SELECT * FROM orders")),1)
        self.assertEqual(self.checkout(key=key,shipping="express").status_code,409)

    def test_invalid_coupon_and_empty_cart(self):
        self.assertEqual(self.checkout().status_code,422)
        self.add(product="roam-bottle",size="750 ml")
        self.assertEqual(self.client.post("/api/v1/checkout/quote",json={"coupon":"TRAIL10"}).status_code,422)
        self.assertEqual(self.client.post("/api/v1/checkout/quote",json={"coupon":"INVALID"}).status_code,422)
        quote = self.client.post("/api/v1/checkout/quote",json={"shipping":"express"}).json()
        self.assertEqual(quote["shipping"],1995)

    def test_atomic_checkout_rolls_back_on_stock_failure(self):
        self.add()
        self.add(product="roam-bottle",size="750 ml")
        self.db.query("UPDATE products SET stock=0 WHERE id='roam-bottle'")
        result = self.checkout(coupon="TRAIL10")
        self.assertEqual(result.status_code,409,result.text)
        self.assertEqual(self.db.query("SELECT stock FROM products WHERE id='ridgeline-35'")[0]["stock"],24)
        self.assertEqual(self.db.query("SELECT * FROM orders"),[])
        self.assertEqual(self.db.query("SELECT uses FROM coupons WHERE code='TRAIL10'")[0]["uses"],0)
        self.assertEqual(self.client.get("/api/v1/cart").json()["count"],2)

    def test_concurrent_checkouts_cannot_oversell_last_unit(self):
        other = TestClient(app)
        other.post("/api/v1/auth/register",json={"name":"Other Customer","email":"other@example.com","password":"TrailTest2026"})
        self.db.query("UPDATE products SET stock=1 WHERE id='ridgeline-35'")
        self.assertEqual(self.add().status_code,200)
        self.assertEqual(self.add(other).status_code,200)
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda c:self.checkout(c).status_code,[self.client,other]))
        self.assertEqual(sorted(results),[201,409])
        self.assertEqual(self.db.query("SELECT stock FROM products WHERE id='ridgeline-35'")[0]["stock"],0)
        self.assertEqual(len(self.db.query("SELECT * FROM orders")),1)
        other.close()

    def test_cancellation_restores_inventory_exactly_once(self):
        self.add()
        ident = self.checkout(coupon="TRAIL10").json()["order"]["id"]
        self.assertEqual(self.client.post(f"/api/v1/orders/{ident}/cancel").status_code,200)
        self.assertEqual(self.client.post(f"/api/v1/orders/{ident}/cancel").status_code,409)
        self.assertEqual(self.db.query("SELECT stock FROM products WHERE id='ridgeline-35'")[0]["stock"],24)
        self.assertEqual(self.db.query("SELECT uses FROM coupons WHERE code='TRAIL10'")[0]["uses"],0)

    def test_customer_cannot_read_other_orders_or_use_admin_endpoints(self):
        self.add()
        ident = self.checkout().json()["order"]["id"]
        other = TestClient(app)
        other.post("/api/v1/auth/register",json={"name":"Other Customer","email":"other@example.com","password":"TrailTest2026"})
        self.assertEqual(other.get(f"/api/v1/orders/{ident}").status_code,404)
        self.assertEqual(other.post(f"/api/v1/orders/{ident}/cancel").status_code,409)
        self.assertEqual(other.get("/api/v1/admin/dashboard").status_code,403)
        self.assertEqual(other.post("/api/v1/admin/products",json=PRODUCT).status_code,403)
        other.close()

    def test_review_create_update_delete_and_ratings(self):
        path = "/api/v1/products/ridgeline-35/review"
        self.assertEqual(self.client.put(path,json={"rating":6,"title":"Hello","body":"A useful trail review."}).status_code,422)
        self.assertEqual(self.client.put(path,json={"rating":4,"title":"Great pack","body":"A useful companion on the trail."}).status_code,200)
        product = self.client.get("/api/v1/products/ridgeline-35").json()["product"]
        self.assertEqual(product["rating"],4)
        self.assertEqual(product["review_count"],1)
        self.client.put(path,json={"rating":5,"title":"Even better","body":"Still a useful companion after a second trip."})
        self.assertEqual(len(self.db.query("SELECT * FROM reviews")),1)
        self.assertEqual(self.client.delete(path).status_code,200)
        self.assertEqual(self.db.query("SELECT * FROM reviews"),[])

    def test_wishlist_create_and_delete(self):
        self.client.put("/api/v1/wishlist/ridgeline-35")
        self.client.put("/api/v1/wishlist/ridgeline-35")
        self.assertEqual(len(self.client.get("/api/v1/wishlist").json()["products"]),1)
        self.client.delete("/api/v1/wishlist/ridgeline-35")
        self.assertEqual(self.db.query("SELECT * FROM wishlist"),[])

    def test_product_crud_archive_restore_and_audit(self):
        self.admin()
        created = self.client.post("/api/v1/admin/products",json=PRODUCT)
        self.assertEqual(created.status_code,201,created.text)
        ident = created.json()["product"]["id"]
        updated = self.client.put(f"/api/v1/admin/products/{ident}",json={**PRODUCT,"price":6900,"stock":5})
        self.assertEqual(updated.json()["product"]["stock"],5)
        self.assertEqual(self.client.delete(f"/api/v1/admin/products/{ident}").status_code,200)
        self.assertEqual(self.client.get(f"/api/v1/products/{ident}").status_code,404)
        self.assertEqual(self.client.post(f"/api/v1/admin/products/{ident}/restore").status_code,200)
        self.assertEqual(self.client.get(f"/api/v1/products/{ident}").status_code,200)
        self.assertEqual(len(self.db.query("SELECT * FROM audit_log")),4)

    def test_order_state_machine_and_historical_price(self):
        self.add()
        ident = self.checkout().json()["order"]["id"]
        self.admin()
        path = f"/api/v1/admin/orders/{ident}"
        self.assertEqual(self.client.patch(path,json={"status":"delivered"}).status_code,409)
        for status in ["packing","shipped","delivered"]:
            self.assertEqual(self.client.patch(path,json={"status":status}).status_code,200)
        self.assertEqual(self.client.patch(path,json={"status":"cancelled"}).status_code,409)
        self.db.query("UPDATE products SET price=19900 WHERE id='ridgeline-35'")
        order = self.client.get(f"/api/v1/orders/{ident}").json()["order"]
        self.assertEqual(order["items"][0]["price"],16900)
        self.assertEqual([e["status"] for e in order["events"]],["confirmed","packing","shipped","delivered"])

    def test_csrf_origin_rejected_and_health_telemetry(self):
        response = self.client.post("/api/v1/auth/logout",headers={"Origin":"https://evil.example"})
        self.assertEqual(response.status_code,403)
        health = self.client.get("/api/health")
        self.assertEqual(health.json()["status"],"ok")
        self.assertEqual(health.json()["database"],"sqlite")
        self.assertIn("X-Request-ID",health.headers)
        self.assertIn("Server-Timing",health.headers)

    def test_login_rate_limit(self):
        for _ in range(12):
            self.assertEqual(self.client.post("/api/v1/auth/login",json={"email":"no@example.com","password":"NotAPassword1"}).status_code,401)
        self.assertEqual(self.client.post("/api/v1/auth/login",json={"email":"no@example.com","password":"NotAPassword1"}).status_code,429)

    def test_admin_setup_requires_private_token_and_is_consumed_once(self):
        token = "private-setup-token-" + uuid.uuid4().hex
        email = "store-owner@example.com"
        self.db.query("INSERT INTO admin_setup(token_hash,email,expires_at) VALUES(?,?,?)", (digest(token), email, int(time.time()) + 3600))
        body = {"name": "Store Owner", "email": email, "password": "StorePassword2026"}
        self.assertEqual(self.client.post("/api/v1/auth/register", json=body).status_code, 409)
        self.assertEqual(self.client.post("/api/v1/auth/admin-setup", json={**body, "setup_token": "incorrect-token-" + uuid.uuid4().hex}).status_code, 403)
        self.assertEqual(self.client.post("/api/v1/auth/admin-setup", json={**body, "email": "different@example.com", "setup_token": token}).status_code, 403)
        created = self.client.post("/api/v1/auth/admin-setup", json={**body, "setup_token": token})
        self.assertEqual(created.status_code, 201, created.text)
        self.assertEqual(created.json()["user"]["role"], "admin")
        self.assertEqual(self.client.get("/api/v1/admin/dashboard").status_code, 200)
        self.assertEqual(self.db.query("SELECT * FROM admin_setup"), [])
        self.assertEqual(self.client.post("/api/v1/auth/admin-setup", json={**body, "setup_token": token}).status_code, 403)


if __name__ == "__main__":
    unittest.main()
