import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.bootstrap import bootstrap
from lib.db import client, ensure_indexes
from routers import auth, data, donations, inventory, items, reports, settings


async def _startup_tasks() -> None:
    await ensure_indexes()
    try:
        await bootstrap()
    except Exception:  # never block boot on seed/migration problems
        logging.getLogger(__name__).exception("bootstrap failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(_startup_tasks())  # background: a big index build must not block boot
    yield
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


app = FastAPI(lifespan=lifespan)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "Logistik Karya Kasih Jakarta"}


api_router.include_router(auth.router)
api_router.include_router(settings.router)
api_router.include_router(items.router)
api_router.include_router(donations.router)
api_router.include_router(reports.router)
api_router.include_router(data.router)
api_router.include_router(inventory.router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Include the router in the main app (must stay last)
app.include_router(api_router)
