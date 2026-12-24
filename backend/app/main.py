import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import get_settings
from backend.app.database.seed import seed_database
from backend.app.database.session import get_session_factory, init_db
from backend.app.routes import auth, cart, chat, orders, profile, restaurants
from backend.app.services.simulator import run_order_simulator
from mcp_server.server import get_protected_mcp_app, mcp_server

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db()
        session_factory = get_session_factory()
        db = session_factory()
        try:
            res = seed_database(db, force=False)
            logger.info("Dataset check complete: %s", res)
        except Exception as exc:
            logger.warning("Auto-seed skipped or failed: %s", exc)
        finally:
            db.close()

        stop_event = asyncio.Event()
        sim_task = None
        if settings.enable_order_simulator:
            sim_task = asyncio.create_task(run_order_simulator(stop_event))

        # Run FastMCP session manager lifespan for Streamable HTTP transport
        async with mcp_server.session_manager.run():
            try:
                yield
            finally:
                stop_event.set()
                if sim_task:
                    sim_task.cancel()
                    try:
                        await sim_task
                    except asyncio.CancelledError:
                        pass

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Twiggy Food Ordering Platform with Genie AI Assistant and Remote MCP Server",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=r"^https://twiggy(?:-[a-z0-9-]+)?-manasasowthamini54-5181s-projects\.vercel\.app$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def normalize_mcp_path(request, call_next):
        if request.scope.get("path") == "/mcp":
            request.scope["path"] = "/mcp/"
        return await call_next(request)

    # REST API Routers
    app.include_router(auth.router)
    app.include_router(profile.router)
    app.include_router(restaurants.router)
    app.include_router(cart.router)
    app.include_router(orders.router)
    app.include_router(chat.router)

    # Mount protected remote MCP Server at /mcp (Streamable HTTP + Bearer auth)
    app.mount("/mcp", get_protected_mcp_app())

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "service": "twiggy-genie-backend",
            "mcp_endpoint": "/mcp",
            "ai_provider": settings.ai_provider,
            "gemini_configured": bool(settings.gemini_api_key and not settings.gemini_api_key.startswith("your-")),
        }

    return app


app = create_app()
