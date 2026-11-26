"""Operations commands: python -m backend.manage init|admin."""
import argparse
import getpass
import os
import uuid
from .database import get_db
from .models import Register
from .security import hash_password


def main():
    parser = argparse.ArgumentParser(description="Northline database management")
    parser.add_argument("command", choices=["init", "admin"])
    args = parser.parse_args()
    db = get_db()
    if args.command == "init":
        print(f"Database ready ({db.mode}); {db.query('SELECT COUNT(*) AS n FROM products')[0]['n']} products")
        return
    email = os.getenv("ADMIN_EMAIL") or input("Admin email: ")
    name = os.getenv("ADMIN_NAME") or input("Admin name: ")
    password = os.getenv("ADMIN_PASSWORD") or getpass.getpass("Admin password (8+ characters, letter and number): ")
    data = Register(email=email, name=name, password=password)
    db.query("""INSERT INTO users(id,email,name,password_hash,role) VALUES(?,?,?,?,'admin')
      ON CONFLICT(email) DO UPDATE SET name=excluded.name,password_hash=excluded.password_hash,role='admin'""", (uuid.uuid4().hex, data.email, data.name, hash_password(data.password)))
    print("Administrator account is ready. Sign in through the storefront.")


if __name__ == "__main__":
    main()
