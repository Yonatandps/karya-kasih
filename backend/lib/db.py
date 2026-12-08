"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("id", ASCENDING)], name="id", unique=True),
              IndexModel([("username", ASCENDING)], name="username", unique=True)],
    "sessions": [IndexModel([("token", ASCENDING)], name="token", unique=True),
                 IndexModel([("user_id", ASCENDING)], name="user_id"),
                 IndexModel([("created_at", ASCENDING)], name="ttl", expireAfterSeconds=14 * 24 * 3600)],
    "categories": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "units": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "reasons": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "items": [IndexModel([("id", ASCENDING)], name="id", unique=True),
              IndexModel([("name_lower", ASCENDING)], name="name_lower", unique=True),
              IndexModel([("category_id", ASCENDING)], name="category_id")],
    "incoming": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("item_id", ASCENDING)], name="item_id"),
                 IndexModel([("date", DESCENDING), ("created_at", DESCENDING)], name="date_desc")],
    "outgoing": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("item_id", ASCENDING)], name="item_id"),
                 IndexModel([("date", DESCENDING), ("created_at", DESCENDING)], name="date_desc")],
    "roles": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "inv_categories": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "room_categories": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "field_defs": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                   IndexModel([("entity", ASCENDING), ("order", ASCENDING)], name="entity_order")],
    "people": [IndexModel([("id", ASCENDING)], name="id", unique=True),
               IndexModel([("entity", ASCENDING), ("created_at", ASCENDING)], name="entity_created")],
    "rooms": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "inventory": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                  IndexModel([("room_id", ASCENDING)], name="room_id")],
    "donations": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                  IndexModel([("date", DESCENDING), ("created_at", DESCENDING)], name="date_desc")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
