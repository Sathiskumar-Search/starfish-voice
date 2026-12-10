"""Entry point for Vercel's Python runtime. Local runs use `uvicorn app.main:app`."""

from app.main import app

__all__ = ["app"]
