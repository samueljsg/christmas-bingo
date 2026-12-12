from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.config import settings
from backend.database import create_db_and_tables, seed_database
from backend.routers import cards, games, search


@asynccontextmanager
async def lifespan(_app: FastAPI):
    create_db_and_tables()
    seed_database()
    yield


app = FastAPI(
    title="Holiday Song & Movie Bingo",
    description="Self-hosted interactive Holiday Song & Movie Bingo host dashboard and big-screen player.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(games.router)
app.include_router(search.router)
app.include_router(cards.router)

# Serve optional local media directory (/app/media)
media_dir: Path = settings.resolved_media_dir()
if media_dir.exists():
    app.mount("/media", StaticFiles(directory=str(media_dir)), name="media")

# Serve compiled React frontend static assets in production
static_dir: Path = settings.resolved_static_dir()
assets_dir = static_dir / "assets"
if assets_dir.exists():
    app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")


@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(status_code=404, detail="API endpoint not found")

    if static_dir.exists():
        requested = (static_dir / full_path).resolve()
        try:
            requested.relative_to(static_dir.resolve())
            if full_path and requested.is_file():
                return FileResponse(requested)
        except ValueError:
            pass

        index_file = static_dir / "index.html"
        if index_file.exists():
            return FileResponse(index_file)

    return {
        "message": "Holiday Song & Movie Bingo API is running. Build the frontend or start Vite dev server to view the UI.",
        "docs": "/docs",
        "health": "/api/health",
    }
