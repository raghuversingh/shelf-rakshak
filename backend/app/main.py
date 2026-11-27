import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from .config import settings
from .database import Base, engine
from . import models  # noqa: registers tables
from .services.scheduler import run_loop
from .routers import auth, distributors, batches, scan, dashboard, verification, reports

Base.metadata.create_all(engine)

@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(run_loop()) if settings.scheduler_interval_seconds > 0 else None
    yield
    if task: task.cancel()

app = FastAPI(title="Shelf-Rakshak API", version="0.2.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","), allow_methods=["*"], allow_headers=["*"])

@app.exception_handler(ValueError)
async def value_err(_: Request, e: ValueError): return JSONResponse({"detail": str(e)}, 422)

for r in (auth, distributors, batches, scan, dashboard, verification, reports): app.include_router(r.router)
