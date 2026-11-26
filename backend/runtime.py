"""Request-scoped D1 bindings, with SQLite for local development and tests."""

from contextvars import ContextVar

worker_env = ContextVar("worker_env", default=None)


class DatabaseError(Exception):
    pass


async def query(sql, params=()):
    env = worker_env.get()
    if env is None:
        from .database import get_db

        return get_db().query(sql, params)
    try:
        statement = env.DB.prepare(sql)
        if params:
            statement = statement.bind(*params)
        result = await statement.all()
        if hasattr(result, "to_py"):
            result = result.to_py()
        return result.get("results", [])
    except Exception as exc:
        import logging
        logging.getLogger("northline").exception("d1_query_failed")
        raise DatabaseError(str(exc)) from exc


def database_mode():
    if worker_env.get() is not None:
        return "d1"
    from .database import get_db

    return get_db().mode


async def derive_password(password, salt, rounds):
    if worker_env.get() is None:
        import hashlib

        return hashlib.pbkdf2_hmac(
            "sha256", password.encode(), salt.encode(), rounds
        ).hex()
    from js import Object, Uint8Array, crypto
    from pyodide.ffi import to_js

    raw = Uint8Array.new(to_js(list(password.encode())))
    key = await crypto.subtle.importKey(
        "raw", raw, "PBKDF2", False, to_js(["deriveBits"])
    )
    algorithm = to_js(
        {
            "name": "PBKDF2",
            "salt": Uint8Array.new(to_js(list(salt.encode()))),
            "iterations": rounds,
            "hash": "SHA-256",
        },
        dict_converter=Object.fromEntries,
    )
    value = await crypto.subtle.deriveBits(algorithm, key, 256)
    return bytes(Uint8Array.new(value).to_py()).hex()


async def hash_password(password):
    import secrets
    from .security import ITERATIONS

    # Workers Web Crypto caps a PBKDF2 call at 100,000 iterations.
    rounds = 100_000 if worker_env.get() is not None else ITERATIONS
    salt = secrets.token_hex(16)
    value = await derive_password(password, salt, rounds)
    return f"pbkdf2_sha256${rounds}${salt}${value}"


async def verify_password(password, stored):
    import hmac

    try:
        _, rounds, salt, expected = stored.split("$")
        return hmac.compare_digest(
            await derive_password(password, salt, int(rounds)), expected
        )
    except (ValueError, TypeError):
        return False
