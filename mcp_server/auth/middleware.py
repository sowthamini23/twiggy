from contextlib import contextmanager
from contextvars import ContextVar
from typing import Iterator, Optional

from fastapi import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from backend.app.auth.security import get_user_from_token
from backend.app.database.session import get_session_factory

_current_user_id: ContextVar[Optional[str]] = ContextVar("mcp_current_user_id", default=None)


def get_authenticated_user_id() -> str:
    user_id = _current_user_id.get()
    if not user_id:
        raise PermissionError("Unauthenticated MCP request: valid Bearer token is required.")
    return user_id


@contextmanager
def bind_user_context(user_id: str) -> Iterator[None]:
    """Bind an authenticated user ID to the current async/sync execution context."""
    token = _current_user_id.set(user_id)
    try:
        yield
    finally:
        _current_user_id.reset(token)


class MCPBearerAuthMiddleware:
    """ASGI middleware enforcing Bearer JWT authentication for all MCP HTTP requests."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        # Allow CORS preflight OPTIONS without auth
        if scope.get("method") == "OPTIONS":
            await self.app(scope, receive, send)
            return

        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
        auth_header = headers.get("authorization", "")
        if not auth_header.lower().startswith("bearer "):
            response = JSONResponse(
                {"error": "Unauthorized", "detail": "Missing Bearer token in Authorization header."},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            await response(scope, receive, send)
            return

        raw_token = auth_header.split(" ", 1)[1].strip()
        session_factory = get_session_factory()
        db = session_factory()
        try:
            user = get_user_from_token(db, raw_token)
            user_id = user.id
        except HTTPException as exc:
            response = JSONResponse(
                {"error": "Unauthorized", "detail": exc.detail},
                status_code=exc.status_code,
                headers={"WWW-Authenticate": "Bearer"},
            )
            await response(scope, receive, send)
            return
        finally:
            db.close()

        with bind_user_context(user_id):
            await self.app(scope, receive, send)
