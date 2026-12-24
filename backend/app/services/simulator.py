import asyncio
import json
import logging
from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Set

from backend.app.config import get_settings
from backend.app.database.session import get_session_factory
from backend.app.models import Order
from backend.app.services.orders import ORDER_LIFECYCLE, serialize_order, transition_order_status

logger = logging.getLogger(__name__)


class OrderEventBroker:
    """In-memory pub/sub broker for real-time order SSE updates."""

    def __init__(self) -> None:
        self._order_subs: Dict[str, Set[asyncio.Queue]] = defaultdict(set)
        self._user_subs: Dict[str, Set[asyncio.Queue]] = defaultdict(set)

    def subscribe_order(self, order_id: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=50)
        self._order_subs[order_id].add(q)
        return q

    def unsubscribe_order(self, order_id: str, q: asyncio.Queue) -> None:
        self._order_subs[order_id].discard(q)
        if not self._order_subs[order_id]:
            self._order_subs.pop(order_id, None)

    def subscribe_user(self, user_id: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=50)
        self._user_subs[user_id].add(q)
        return q

    def unsubscribe_user(self, user_id: str, q: asyncio.Queue) -> None:
        self._user_subs[user_id].discard(q)
        if not self._user_subs[user_id]:
            self._user_subs.pop(user_id, None)

    def publish(self, order_id: str, user_id: str, payload: dict) -> None:
        msg = json.dumps(payload, default=str)
        for q in list(self._order_subs.get(order_id, ())):
            try:
                q.put_nowait(msg)
            except asyncio.QueueFull:
                pass
        for q in list(self._user_subs.get(user_id, ())):
            try:
                q.put_nowait(msg)
            except asyncio.QueueFull:
                pass


broker = OrderEventBroker()

STATUS_NOTES = {
    "ACCEPTED": "Restaurant accepted your order and started planning preparation.",
    "PREPARING": "Chefs are preparing your food fresh.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
    "DELIVERED": "Order delivered. Enjoy your meal!",
}


def advance_orders_once(min_age_seconds: int = 15) -> List[dict]:
    """Advance eligible active orders by one lifecycle stage and return updated snapshots."""
    session_factory = get_session_factory()
    db = session_factory()
    updated_payloads: List[dict] = []
    try:
        now = datetime.now(timezone.utc)
        active_orders = (
            db.query(Order)
            .filter(Order.status.in_(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"]))
            .all()
        )
        for order in active_orders:
            updated_at = order.updated_at
            if updated_at.tzinfo is None:
                updated_at = updated_at.replace(tzinfo=timezone.utc)
            age = (now - updated_at).total_seconds()
            if age < min_age_seconds:
                continue
            try:
                idx = ORDER_LIFECYCLE.index(order.status)
            except ValueError:
                continue
            if idx + 1 >= len(ORDER_LIFECYCLE):
                continue
            next_status = ORDER_LIFECYCLE[idx + 1]
            note = STATUS_NOTES.get(next_status, f"Order moved to {next_status}.")
            transition_order_status(db, order, next_status, note=note)
            snapshot = serialize_order(db, order)
            broker.publish(order.id, order.user_id, snapshot)
            updated_payloads.append(snapshot)
    except Exception as exc:
        logger.exception("Order simulator error: %s", exc)
    finally:
        db.close()
    return updated_payloads


async def run_order_simulator(stop_event: asyncio.Event) -> None:
    """Background coroutine advancing order states automatically."""
    settings = get_settings()
    step = max(3, int(settings.order_step_seconds))
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=min(5, step))
            break
        except asyncio.TimeoutError:
            await asyncio.to_thread(advance_orders_once, step)
