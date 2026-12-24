import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from backend.app.auth.security import get_current_user
from backend.app.database.session import get_db, get_session_factory
from backend.app.models import Conversation, User
from backend.app.schemas import ChatRequest, ConversationDetailOut, ConversationOut
from genie.agent import run_genie_turn_stream
from genie.conversation import delete_conversation, get_conversation_history, list_conversations

router = APIRouter(tags=["chat"])


@router.post("/api/chat/stream")
async def chat_stream(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    user_id = current_user.id

    async def event_generator():
        # Streaming responses outlive the request dependency scope. Own a session
        # here so the user and its lazy relationships remain attached while the
        # async generator is producing events.
        stream_db: Session = get_session_factory()()
        try:
            stream_user = stream_db.get(User, user_id)
            if stream_user is None:
                yield {
                    "event": "error",
                    "data": json.dumps({"message": "User no longer exists."}),
                }
                return

            async for ev in run_genie_turn_stream(
                db=stream_db,
                user=stream_user,
                message=payload.message,
                conversation_id=payload.conversation_id,
            ):
                yield {"event": ev["event"], "data": json.dumps(ev["data"], default=str)}
        finally:
            stream_db.close()

    return EventSourceResponse(event_generator())


@router.get("/api/conversations", response_model=List[ConversationOut])
def get_conversations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return list_conversations(db, current_user.id)


@router.get("/api/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation_detail(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    messages = get_conversation_history(db, conv.id, max_messages=100)
    return {
        "id": conv.id,
        "title": conv.title,
        "created_at": conv.created_at,
        "updated_at": conv.updated_at,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "tool_events": m.tool_events or [],
                "created_at": m.created_at,
            }
            for m in messages
        ],
    }


@router.delete("/api/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = delete_conversation(db, current_user.id, conversation_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
