from datetime import datetime, timezone
from typing import Any, List, Optional

from sqlalchemy.orm import Session

from backend.app.models import Conversation, ConversationMessage


def get_or_create_conversation(
    db: Session,
    user_id: str,
    conversation_id: Optional[str] = None,
    initial_message: Optional[str] = None,
) -> Conversation:
    if conversation_id:
        conv = (
            db.query(Conversation)
            .filter(Conversation.id == conversation_id, Conversation.user_id == user_id)
            .first()
        )
        if conv:
            return conv

    title = "New conversation"
    if initial_message:
        clean = " ".join(initial_message.strip().split())
        title = (clean[:60] + "…") if len(clean) > 60 else clean

    conv = Conversation(user_id=user_id, title=title)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return conv


def get_conversation_history(db: Session, conversation_id: str, max_messages: int = 24) -> List[ConversationMessage]:
    rows = (
        db.query(ConversationMessage)
        .filter(ConversationMessage.conversation_id == conversation_id)
        .order_by(ConversationMessage.created_at.desc())
        .limit(max_messages)
        .all()
    )
    rows.reverse()
    return rows


def append_message(
    db: Session,
    conversation: Conversation,
    role: str,
    content: str,
    tool_events: Optional[List[Any]] = None,
) -> ConversationMessage:
    msg = ConversationMessage(
        conversation_id=conversation.id,
        role=role,
        content=content,
        tool_events=tool_events or [],
    )
    conversation.updated_at = datetime.now(timezone.utc)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


def list_conversations(db: Session, user_id: str, limit: int = 30) -> List[Conversation]:
    return (
        db.query(Conversation)
        .filter(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc())
        .limit(max(1, min(limit, 100)))
        .all()
    )


def delete_conversation(db: Session, user_id: str, conversation_id: str) -> bool:
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .first()
    )
    if not conv:
        return False
    db.delete(conv)
    db.commit()
    return True
