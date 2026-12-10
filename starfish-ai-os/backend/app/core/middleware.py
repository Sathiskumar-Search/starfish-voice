"""Request id, structured access log, security headers and a simple rate limiter."""

import logging
import time
import uuid
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from app.core.config import Settings

log = logging.getLogger("starfish.access")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": "no-store",
}

RATE_LIMIT_EXEMPT = {"/api/v1/health", "/api/v1/health/ready"}


class SlidingWindowLimiter:
    """In-process limiter keyed by client. Correct for a single replica only."""

    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, now: float | None = None) -> tuple[bool, int]:
        now = time.monotonic() if now is None else now
        hits = self._hits[key]
        while hits and now - hits[0] >= self.window:
            hits.popleft()
        if len(hits) >= self.limit:
            retry_after = max(1, int(self.window - (now - hits[0])))
            return False, retry_after
        hits.append(now)
        return True, 0


def install_middleware(app: FastAPI, settings: Settings) -> None:
    limiter = SlidingWindowLimiter(settings.rate_limit_requests, settings.rate_limit_window_seconds)
    app.state.rate_limiter = limiter

    @app.middleware("http")
    async def _request_context(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        incoming = request.headers.get("x-request-id", "")
        request_id = incoming if 8 <= len(incoming) <= 64 and incoming.isascii() else ""
        request.state.request_id = request_id or uuid.uuid4().hex
        started = time.perf_counter()

        if request.url.path not in RATE_LIMIT_EXEMPT:
            client = request.client.host if request.client else "unknown"
            allowed, retry_after = limiter.allow(client)
            if not allowed:
                response: Response = JSONResponse(
                    {
                        "error": {
                            "code": "rate_limited",
                            "message": "Too many requests",
                            "request_id": request.state.request_id,
                        }
                    },
                    status_code=429,
                    headers={"Retry-After": str(retry_after)},
                )
                response.headers["X-Request-ID"] = request.state.request_id
                return response

        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        for key, value in SECURITY_HEADERS.items():
            response.headers.setdefault(key, value)
        log.info(
            "request",
            extra={
                "request_id": request.state.request_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                "principal_id": getattr(request.state, "principal_id", None),
            },
        )
        return response
