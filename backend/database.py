"""One SQL interface for local SQLite, Cloudflare D1 and hosted Turso SQLite."""

from __future__ import annotations
import json
import os
import sqlite3
import threading
from contextlib import closing
from functools import lru_cache
from pathlib import Path
import httpx
from .catalog import PRODUCTS

ROOT = Path(__file__).resolve().parent


from .runtime import DatabaseError


def load_env():
    if os.getenv("VERCEL"):
        return
    for name in (".env", ".env.local"):
        path = ROOT.parent / name
        if path.exists():
            for line in path.read_text().splitlines():
                if line.strip() and not line.lstrip().startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env()


class Database:
    def __init__(self, mode: str, path: str, url: str, token: str):
        self.mode, self.path, self.url, self.token = mode, path, url, token
        self.ready = False
        self.lock = threading.Lock()
        self.client = httpx.Client(timeout=20) if mode != "sqlite" else None

    def query(self, sql: str, params: tuple | list = ()) -> list[dict]:
        try:
            if self.mode == "sqlite":
                Path(self.path).parent.mkdir(parents=True, exist_ok=True)
                with closing(sqlite3.connect(self.path, timeout=15)) as con, con:
                    con.row_factory = sqlite3.Row
                    con.execute("PRAGMA foreign_keys=ON")
                    con.execute("PRAGMA busy_timeout=15000")
                    return [dict(r) for r in con.execute(sql, params).fetchall()]
            if self.mode == "d1":
                response = self.client.post(
                    self.url,
                    headers={"Authorization": f"Bearer {self.token}"},
                    json={"sql": sql, "params": list(params)},
                )
                payload = response.json()
                if not response.is_success or not payload.get("success"):
                    raise DatabaseError(
                        json.dumps(
                            payload.get("errors", [{"message": "D1 request failed"}])
                        )
                    )
                result = payload["result"]
                if any(not r.get("success", True) for r in result):
                    raise DatabaseError("D1 statement failed")
                return result[-1].get("results", []) if result else []
            args = [
                {"type": "null"}
                if p is None
                else {"type": "integer", "value": str(p)}
                if isinstance(p, int)
                else {"type": "text", "value": str(p)}
                for p in params
            ]
            response = self.client.post(
                self.url + "/v2/pipeline",
                headers={"Authorization": f"Bearer {self.token}"},
                json={
                    "requests": [
                        {"type": "execute", "stmt": {"sql": sql, "args": args}},
                        {"type": "close"},
                    ]
                },
            )
            response.raise_for_status()
            result = response.json()["results"][0]
            if result["type"] == "error":
                raise DatabaseError(
                    result["error"].get("message", "Database request failed")
                )
            data = result["response"]["result"]
            cols = [c["name"] for c in data["cols"]]

            def decode(v):
                return (
                    None
                    if v["type"] == "null"
                    else int(v["value"])
                    if v["type"] == "integer"
                    else float(v["value"])
                    if v["type"] == "float"
                    else v["value"]
                )

            return [dict(zip(cols, [decode(v) for v in row])) for row in data["rows"]]
        except (sqlite3.Error, httpx.HTTPError, KeyError, ValueError) as exc:
            raise DatabaseError(str(exc)) from exc

    def initialize(self):
        if self.ready:
            return
        with self.lock:
            if self.ready:
                return
            # Do not rewrite seed data on subsequent deployments.
            try:
                if self.query("SELECT version FROM schema_version WHERE version=1"):
                    self.query("CREATE TABLE IF NOT EXISTS admin_setup (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, expires_at INTEGER NOT NULL)")
                    self.query("CREATE TRIGGER IF NOT EXISTS consume_admin_setup AFTER INSERT ON users WHEN NEW.role='admin' BEGIN DELETE FROM admin_setup WHERE email=NEW.email; END")
                    self.ready = True
                    return
            except DatabaseError:
                pass
            schema = (ROOT / "schema.sql").read_text()
            if self.mode == "sqlite":
                Path(self.path).parent.mkdir(parents=True, exist_ok=True)
                with closing(sqlite3.connect(self.path)) as con, con:
                    con.execute("PRAGMA journal_mode=WAL")
                    con.executescript(schema)
            elif self.mode == "d1":
                self.query(schema)
            else:
                statement = ""
                for line in schema.splitlines(keepends=True):
                    statement += line
                    if sqlite3.complete_statement(statement):
                        if statement.strip():
                            self.query(statement)
                        statement = ""
            for p in PRODUCTS:
                (
                    slug,
                    name,
                    category,
                    price,
                    compare_price,
                    stock,
                    image,
                    badge,
                    color,
                    sizes,
                    specs,
                    description,
                    featured,
                ) = p
                self.query(
                    """INSERT OR IGNORE INTO products
                  (id,slug,name,category,price,compare_price,stock,image,badge,color,sizes,specs,description,featured)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        slug,
                        slug,
                        name,
                        category,
                        price,
                        compare_price,
                        stock,
                        f"/images/{image}.svg",
                        badge,
                        color,
                        json.dumps(sizes),
                        json.dumps(specs),
                        description,
                        featured,
                    ),
                )
            self.query("INSERT OR IGNORE INTO schema_version(version) VALUES(1)")
            self.ready = True


@lru_cache(maxsize=4)
def _database(mode, path, url, token):
    db = Database(mode, path, url, token)
    db.initialize()
    return db


def get_db() -> Database:
    if os.getenv("CLOUDFLARE_D1_DATABASE_ID"):
        account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
        ident = os.environ["CLOUDFLARE_D1_DATABASE_ID"]
        return _database(
            "d1",
            "",
            f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{ident}/query",
            os.environ["CLOUDFLARE_API_TOKEN"],
        )
    if os.getenv("TURSO_DATABASE_URL"):
        url = (
            os.environ["TURSO_DATABASE_URL"]
            .replace("libsql://", "https://")
            .replace("turso://", "https://")
            .rstrip("/")
        )
        return _database("turso", "", url, os.environ["TURSO_AUTH_TOKEN"])
    if os.getenv("VERCEL"):
        raise DatabaseError(
            "A persistent database must be configured before deployment"
        )
    return _database(
        "sqlite",
        os.getenv("DATABASE_PATH", str(ROOT.parent / "data" / "northline.sqlite3")),
        "",
        "",
    )
