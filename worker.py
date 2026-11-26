"""Cloudflare's ASGI entrypoint for the existing Python commerce application."""
from workers import asgi
from backend.main import app

Default = asgi.entrypoint(app)
