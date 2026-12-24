import asyncio
import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from backend.app.auth.security import get_current_user, get_user_from_token
from backend.app.database.session import get_db
from backend.app.models import User
from backend.app.schemas import (
    CancelOrderRequest,
    OrderOut,
    OrderPreviewOut,
    PlaceOrderRequest,
)
from backend.app.services.orders import (
    OrderRuleError,
    cancel_order_service,
    list_orders_service,
    place_order_service,
    preview_order_service,
    track_order_service,
)
from backend.app.services.simulator import broker

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/preview", response_model=OrderPreviewOut)
def preview_order(
    max_budget: Optional[float] = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return preview_order_service(db=db, user=current_user, max_budget=max_budget)
    except OrderRuleError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def place_order(
    payload: PlaceOrderRequest,
    max_budget: Optional[float] = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        order = place_order_service(
            db=db,
            user=current_user,
            confirmation_id=payload.confirmation_id,
            explicit_user_confirmation=payload.explicit_user_confirmation,
            high_value_confirmed=payload.high_value_confirmed,
            max_budget=max_budget,
        )
        broker.publish(order["id"], current_user.id, order)
        return order
    except OrderRuleError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("", response_model=List[OrderOut])
def list_orders(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_orders_service(db=db, user=current_user, limit=limit)


@router.get("/{order_id}/stream")
async def stream_order_status(
    order_id: str,
    request: Request,
    token: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """SSE endpoint streaming live status updates for a specific authenticated user's order."""
    auth_header = request.headers.get("authorization", "")
    raw_token = token
    if not raw_token and auth_header.lower().startswith("bearer "):
        raw_token = auth_header.split(" ", 1)[1].strip()
    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authentication token.")

    user = get_user_from_token(db, raw_token)
    try:
        initial = track_order_service(db, user, order_id)
    except OrderRuleError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    q = broker.subscribe_order(initial["id"])

    async def event_generator():
        try:
            yield {"event": "order_update", "data": json.dumps(initial, default=str)}
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield {"event": "order_update", "data": msg}
                    parsed = json.loads(msg)
                    if parsed.get("status") in ("DELIVERED", "CANCELLED"):
                        break
                except asyncio.TimeoutError:
                    yield {"event": "heartbeat", "data": "{}"}
        finally:
            broker.unsubscribe_order(initial["id"], q)

    return EventSourceResponse(event_generator())


@router.get("/{order_id}", response_model=OrderOut)
def get_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return track_order_service(db=db, user=current_user, order_id=order_id)
    except OrderRuleError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{order_id}/cancel", response_model=OrderOut)
def cancel_order(
    order_id: str,
    payload: CancelOrderRequest = CancelOrderRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        order = cancel_order_service(db=db, user=current_user, order_id=order_id, reason=payload.reason)
        broker.publish(order["id"], current_user.id, order)
        return order
    except OrderRuleError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
