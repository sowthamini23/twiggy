import json
import os
import time
from typing import Any, AsyncGenerator, Dict, List, Optional

from google import genai
from google.genai import types
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import Order, User
from backend.app.services.cart import serialize_cart
from backend.app.services.guardrails import extract_explicit_budget, is_explicit_order_confirmation
from genie.conversation import (
    append_message,
    get_conversation_history,
    get_or_create_conversation,
)
from genie.prompts import build_system_prompt
from genie.tool_executor import TOOL_LABELS, execute_mcp_tool, summarize_tool_result


# Gemini 3.5 Flash-Lite standard paid-tier list rates (USD per 1M tokens).
INPUT_COST_PER_1M = 0.30
OUTPUT_COST_PER_1M = 2.50
_last_eval_model_call_at = 0.0


def _generate_content(client, model: str, contents: List[types.Content], config):
    """Generate one turn, with optional eval-only pacing for free-tier API limits."""
    global _last_eval_model_call_at
    interval = max(0.0, float(os.getenv("GENIE_EVAL_MIN_MODEL_INTERVAL_SECONDS", "0")))
    if interval:
        wait_seconds = interval - (time.monotonic() - _last_eval_model_call_at)
        if wait_seconds > 0:
            time.sleep(wait_seconds)
        _last_eval_model_call_at = time.monotonic()
    for attempt in range(3):
        try:
            return client.models.generate_content(model=model, contents=contents, config=config)
        except Exception as exc:
            status_code = getattr(exc, "code", None)
            transient_disconnect = any(
                phrase in str(exc).lower()
                for phrase in ("server disconnected", "connection reset", "remoteprotocolerror", "timed out")
            )
            if not interval or (status_code not in (429, 503) and not transient_disconnect) or attempt == 2:
                raise
            retry_seconds = 5.0
            for detail in (getattr(exc, "details", {}) or {}).get("error", {}).get("details", []):
                retry_delay = detail.get("retryDelay") if isinstance(detail, dict) else None
                if retry_delay and str(retry_delay).endswith("s"):
                    try:
                        retry_seconds = max(retry_seconds, float(str(retry_delay)[:-1]))
                    except ValueError:
                        pass
            time.sleep(retry_seconds)


def build_gemini_tools() -> types.Tool:
    declarations = [
        types.FunctionDeclaration(
            name="search_restaurants",
            description="Search Twiggy restaurants by cuisine, city/location, budget (max dish price in INR), diet, rating, and delivery ETA.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "query": {"type": "STRING", "description": "Optional name, keyword, or restaurant ID (e.g., R001)."},
                    "cuisine": {"type": "STRING", "description": "Cuisine such as South Indian, North Indian, Chinese, Biryani, Desserts, Street Food, Healthy, Seafood."},
                    "city": {"type": "STRING", "description": "City name (defaults to user's profile city)."},
                    "budget": {"type": "NUMBER", "description": "Optional max dish price filter in INR."},
                    "diet": {"type": "STRING", "description": "Dietary filter: veg, jain, eggetarian, or nonveg."},
                    "min_rating": {"type": "NUMBER", "description": "Minimum restaurant rating (0 to 5)."},
                    "max_eta_minutes": {"type": "INTEGER", "description": "Maximum delivery ETA in minutes."},
                    "open_only": {"type": "BOOLEAN", "description": "Whether to return only open restaurants (default true)."},
                    "limit": {"type": "INTEGER", "description": "Maximum number of restaurants to return (default 12)."},
                },
            },
        ),
        types.FunctionDeclaration(
            name="get_menu",
            description="Fetch a restaurant's menu and dish attributes, automatically filtering out dishes unsafe for the user's diet and allergens.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "restaurant_id": {"type": "STRING", "description": "Restaurant ID, e.g., R001."},
                    "diet": {"type": "STRING", "description": "Optional stricter diet filter: veg, jain, eggetarian, nonveg."},
                    "max_price": {"type": "NUMBER", "description": "Max dish price in INR."},
                    "min_spice": {"type": "INTEGER", "description": "Minimum spice level (0 to 5)."},
                    "max_spice": {"type": "INTEGER", "description": "Maximum spice level (0 to 5)."},
                    "exclude_allergens": {
                        "type": "ARRAY",
                        "items": {"type": "STRING"},
                        "description": "Extra allergens to exclude in addition to user profile allergens.",
                    },
                    "search": {"type": "STRING", "description": "Dish keyword search (e.g., biryani, paneer, dosa, dessert)."},
                    "max_eta_minutes": {"type": "INTEGER", "description": "Maximum dish delivery ETA in minutes."},
                    "safe_only": {"type": "BOOLEAN", "description": "Exclude unsafe items (default true)."},
                },
                "required": ["restaurant_id"],
            },
        ),
        types.FunctionDeclaration(
            name="add_to_cart",
            description="Add a dish to the authenticated user's cart after backend validation of open status, dietary rules, and allergen rules.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "dish_id": {"type": "STRING", "description": "Exact dish ID, e.g., D0001."},
                    "quantity": {"type": "INTEGER", "description": "Number of units to add (1 to 50)."},
                    "max_budget": {"type": "NUMBER", "description": "Optional full-order total limit explicitly stated by the user in INR, including fees."},
                    "replace_existing_restaurant": {
                        "type": "BOOLEAN",
                        "description": "Set true only if replacing items from a different restaurant.",
                    },
                },
                "required": ["dish_id"],
            },
        ),
        types.FunctionDeclaration(
            name="replace_cart_item",
            description="Atomically swap one existing cart dish for another after validating the replacement against restaurant status, diet, and allergens.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "old_dish_id": {"type": "STRING", "description": "Exact dish ID currently in the cart."},
                    "new_dish_id": {"type": "STRING", "description": "Exact safe replacement dish ID."},
                    "quantity": {"type": "INTEGER", "description": "Optional replacement quantity; defaults to the old item's quantity."},
                    "max_budget": {"type": "NUMBER", "description": "Optional full-order total limit explicitly stated by the user in INR, including fees."},
                },
                "required": ["old_dish_id", "new_dish_id"],
            },
        ),
        types.FunctionDeclaration(
            name="view_cart",
            description="View the authenticated user's current cart with item quantities, subtotal, taxes, fees, delivery ETA, and final total.",
            parameters={"type": "OBJECT", "properties": {}},
        ),
        types.FunctionDeclaration(
            name="preview_order",
            description="Validate the cart and generate a secure, expiring, single-use backend confirmation_id with the full price breakdown and ETA.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "max_budget": {"type": "NUMBER", "description": "Optional explicit budget stated by the user in INR."},
                },
            },
        ),
        types.FunctionDeclaration(
            name="place_order",
            description="Place an order ONLY after showing preview_order breakdown and receiving explicit user confirmation. Never call on vague statements like 'looks good' or 'maybe'.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "confirmation_id": {"type": "STRING", "description": "Exact confirmation_id returned by preview_order."},
                    "explicit_user_confirmation": {
                        "type": "BOOLEAN",
                        "description": "True only when the user explicitly confirmed placing the order.",
                    },
                    "high_value_confirmed": {
                        "type": "BOOLEAN",
                        "description": "True only when total > ₹2,000 AND the user gave an extra explicit confirmation.",
                    },
                    "max_budget": {"type": "NUMBER", "description": "Optional explicit budget stated by the user in INR."},
                },
                "required": ["confirmation_id"],
            },
        ),
        types.FunctionDeclaration(
            name="track_order",
            description="Retrieve the current status and status history of an authenticated user's order by order ID or order number.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "order_id": {"type": "STRING", "description": "Order UUID or order number (e.g., TWG-...)."},
                },
                "required": ["order_id"],
            },
        ),
        types.FunctionDeclaration(
            name="cancel_order",
            description="Cancel an authenticated user's order if it is still in PLACED or ACCEPTED status.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "order_id": {"type": "STRING", "description": "Order UUID or order number (e.g., TWG-...)."},
                    "reason": {"type": "STRING", "description": "Reason for cancellation."},
                },
                "required": ["order_id"],
            },
        ),
    ]
    return types.Tool(function_declarations=declarations)


def _format_active_orders_summary(db: Session, user_id: str) -> str:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user_id)
        .order_by(Order.created_at.desc())
        .limit(5)
        .all()
    )
    if not orders:
        return "None"
    parts = [f"{o.order_number} (id={o.id}, status={o.status}, total=₹{o.total:.2f})" for o in orders]
    return "; ".join(parts)


def _format_usual_orders(db: Session, user_id: str) -> str:
    """Summarize recent purchased dishes for useful, explicitly grounded preference memory."""
    from backend.app.models import OrderItem, Restaurant

    rows = (
        db.query(OrderItem.dish_name, OrderItem.quantity, Restaurant.name)
        .join(Order, OrderItem.order_id == Order.id)
        .join(Restaurant, Order.restaurant_id == Restaurant.id)
        .filter(Order.user_id == user_id, Order.status != "CANCELLED")
        .order_by(Order.created_at.desc())
        .limit(30)
        .all()
    )
    counts = {}
    for dish_name, quantity, restaurant_name in rows:
        key = (dish_name, restaurant_name)
        counts[key] = counts.get(key, 0) + int(quantity or 1)
    ranked = sorted(counts.items(), key=lambda entry: (-entry[1], entry[0][0].lower()))[:8]
    return "; ".join(f"{dish} from {restaurant} ({count} ordered)" for (dish, restaurant), count in ranked) or "No order history yet."


def _extract_gemini_function_calls(response) -> List[Any]:
    calls = []
    if getattr(response, "function_calls", None):
        return list(response.function_calls)
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        content = getattr(cand, "content", None)
        if not content:
            continue
        for part in getattr(content, "parts", None) or []:
            fc = getattr(part, "function_call", None)
            if fc is not None:
                calls.append(fc)
    return calls


def _extract_text(response) -> str:
    try:
        if response.text:
            return response.text
    except Exception:
        pass
    texts = []
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        content = getattr(cand, "content", None)
        if not content:
            continue
        for part in getattr(content, "parts", None) or []:
            t = getattr(part, "text", None)
            if t:
                texts.append(t)
    return "".join(texts)


def _estimate_cost(prompt_tokens: int, output_tokens: int) -> float:
    return round(
        (prompt_tokens / 1_000_000.0) * INPUT_COST_PER_1M + (output_tokens / 1_000_000.0) * OUTPUT_COST_PER_1M,
        6,
    )


async def run_genie_turn_stream(
    db: Session,
    user: User,
    message: str,
    conversation_id: Optional[str] = None,
    max_tool_rounds: int = 8,
) -> AsyncGenerator[Dict[str, Any], None]:
    """Run a single multi-turn Genie agent turn and yield real SSE event dicts."""
    start_time = time.perf_counter()
    settings = get_settings()

    conversation = get_or_create_conversation(db, user.id, conversation_id=conversation_id, initial_message=message)
    yield {
        "event": "conversation",
        "data": {"conversation_id": conversation.id, "title": conversation.title},
    }

    if not settings.gemini_api_key or settings.gemini_api_key.startswith("your-"):
        err_msg = (
            "Gemini API key is not configured. Set GEMINI_API_KEY in your .env file to enable live Genie responses."
        )
        yield {"event": "error", "data": {"message": err_msg}}
        return

    # Persist user turn and build history for multi-turn context
    history_rows = get_conversation_history(db, conversation.id, max_messages=20)
    previous_assistant_turn = next((row for row in reversed(history_rows) if row.role == "assistant"), None)
    previous_turn_had_preview = bool(
        previous_assistant_turn
        and any(
            event.get("tool") == "preview_order"
            and event.get("ok")
            and (event.get("result") or {}).get("preview", {}).get("confirmation_id")
            for event in (previous_assistant_turn.tool_events or [])
        )
    )
    explicit_budget = extract_explicit_budget(message)
    if explicit_budget is None:
        explicit_budget = next(
            (
                value
                for value in (
                    extract_explicit_budget(row.content)
                    for row in reversed(history_rows)
                    if row.role == "user"
                )
                if value is not None
            ),
            None,
        )
    append_message(db, conversation, role="user", content=message)

    profile = user.profile
    prefs = user.preferences
    system_prompt = build_system_prompt(
        user_name=user.name,
        city=profile.city if profile else "Bengaluru",
        diet=profile.diet if profile else "veg",
        allergens=list(profile.allergens or []) if profile else [],
        default_budget=profile.default_budget if profile else None,
        favorite_cuisines=list(prefs.favorite_cuisines or []) if prefs else [],
        favorite_restaurant_ids=list(prefs.favorite_restaurant_ids or []) if prefs else [],
        active_orders_summary=_format_active_orders_summary(db, user.id),
        usual_orders_summary=_format_usual_orders(db, user.id),
        preferred_language=prefs.preferred_language if prefs else "auto",
    )

    contents: List[types.Content] = []
    for row in history_rows:
        role = "user" if row.role == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=row.content)]))
    contents.append(types.Content(role="user", parts=[types.Part.from_text(text=message)]))

    client = genai.Client(api_key=settings.gemini_api_key)
    tool_config = build_gemini_tools()
    gen_config = types.GenerateContentConfig(
        system_instruction=system_prompt,
        tools=[tool_config],
        temperature=0.2,
    )

    tool_events: List[Dict[str, Any]] = []
    total_prompt_tokens = 0
    total_output_tokens = 0
    final_text = ""
    latest_preview: Optional[Dict[str, Any]] = None
    latest_order: Optional[Dict[str, Any]] = None
    cart_changed = False

    try:
        for _round in range(max_tool_rounds):
            response = _generate_content(
                client,
                model=settings.gemini_model,
                contents=contents,
                config=gen_config,
            )

            usage = getattr(response, "usage_metadata", None)
            if usage:
                total_prompt_tokens += int(getattr(usage, "prompt_token_count", 0) or 0)
                total_output_tokens += int(getattr(usage, "candidates_token_count", 0) or 0)

            function_calls = _extract_gemini_function_calls(response)
            if not function_calls:
                final_text = _extract_text(response).strip()
                break

            # Append model turn containing function calls
            if getattr(response, "candidates", None) and response.candidates[0].content:
                contents.append(response.candidates[0].content)

            response_parts: List[types.Part] = []
            for fc in function_calls:
                tool_name = fc.name
                tool_args = dict(fc.args) if fc.args else {}
                label = TOOL_LABELS.get(tool_name, f"Running {tool_name}")

                yield {
                    "event": "tool_start",
                    "data": {"tool": tool_name, "label": label, "args": tool_args},
                }

                if tool_name == "place_order" and not (
                    previous_turn_had_preview and is_explicit_order_confirmation(message)
                ):
                    result = {
                        "ok": False,
                        "error": (
                            "Order placement was blocked because the user's latest message did not explicitly "
                            "confirm the presented order. Show the preview and ask them to reply yes or confirm."
                        ),
                    }
                else:
                    if explicit_budget is not None and tool_name in {
                        "add_to_cart",
                        "replace_cart_item",
                        "preview_order",
                        "place_order",
                    }:
                        tool_args["max_budget"] = explicit_budget
                    if tool_name == "place_order":
                        # Only the current human turn can authorize this call; do not trust the model's booleans.
                        tool_args["explicit_user_confirmation"] = True
                        tool_args["high_value_confirmed"] = True
                    result = execute_mcp_tool(user.id, tool_name, tool_args)
                summary = summarize_tool_result(tool_name, result)

                event_record = {
                    "tool": tool_name,
                    "label": label,
                    "args": tool_args,
                    "ok": bool(result.get("ok")),
                    "summary": summary,
                    "result": result,
                }
                tool_events.append(event_record)

                if tool_name in ("add_to_cart", "replace_cart_item") and result.get("ok"):
                    cart_changed = True
                elif tool_name == "preview_order" and result.get("ok"):
                    latest_preview = result.get("preview")
                elif tool_name == "place_order" and result.get("ok"):
                    latest_order = result.get("order")
                    cart_changed = True

                yield {
                    "event": "tool_result",
                    "data": {
                        "tool": tool_name,
                        "label": label,
                        "ok": bool(result.get("ok")),
                        "summary": summary,
                        "args": tool_args,
                        "data": result,
                        "cart_updated": tool_name in ("add_to_cart", "replace_cart_item", "place_order") and bool(result.get("ok")),
                    },
                }

                response_parts.append(
                    types.Part.from_function_response(
                        name=tool_name,
                        response=result,
                    )
                )

            contents.append(types.Content(role="user", parts=response_parts))

        if not final_text:
            budget_rejection = next(
                (
                    (event.get("result") or {}).get("error")
                    for event in reversed(tool_events)
                    if "over your stated" in str((event.get("result") or {}).get("error", "")).lower()
                ),
                None,
            )
            if budget_rejection and explicit_budget is not None:
                final_text = (
                    f"I couldn't find a safe cart total within your ₹{explicit_budget:.0f} budget. "
                    "No cart changes were made. Would you like me to look for lower-priced options?"
                )
            else:
                summary_response = _generate_content(
                    client,
                    model=settings.gemini_model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_prompt,
                        temperature=0.2,
                    ),
                )
                usage = getattr(summary_response, "usage_metadata", None)
                if usage:
                    total_prompt_tokens += int(getattr(usage, "prompt_token_count", 0) or 0)
                    total_output_tokens += int(getattr(usage, "candidates_token_count", 0) or 0)
                final_text = _extract_text(summary_response).strip()
                if not final_text:
                    final_text = (
                        "I completed the requested tool checks, but could not generate a final summary. "
                        "Please try again."
                    )

        # Stream text cleanly in word-safe chunks so the UI renders smoothly
        chunk_size = 24
        for i in range(0, len(final_text), chunk_size):
            yield {"event": "delta", "data": {"text": final_text[i : i + chunk_size]}}

        append_message(db, conversation, role="assistant", content=final_text, tool_events=tool_events)
        cart_snapshot = serialize_cart(db, user)
        latency_ms = round((time.perf_counter() - start_time) * 1000, 1)

        yield {
            "event": "done",
            "data": {
                "conversation_id": conversation.id,
                "message": final_text,
                "tool_events": tool_events,
                "cart": cart_snapshot,
                "cart_updated": cart_changed,
                "preview": latest_preview,
                "order": latest_order,
                "metrics": {
                    "tool_calls": len(tool_events),
                    "latency_ms": latency_ms,
                    "prompt_tokens": total_prompt_tokens,
                    "output_tokens": total_output_tokens,
                    "estimated_cost_usd": _estimate_cost(total_prompt_tokens, total_output_tokens),
                },
            },
        }
    except Exception as exc:
        err_msg = f"Genie encountered an error: {exc}"
        yield {"event": "error", "data": {"message": err_msg}}


async def run_genie_turn(
    db: Session,
    user: User,
    message: str,
    conversation_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Non-streaming wrapper used by tests and the evaluation harness."""
    final_payload: Dict[str, Any] = {}
    error_msg: Optional[str] = None
    async for ev in run_genie_turn_stream(db, user, message, conversation_id=conversation_id):
        if ev["event"] == "done":
            final_payload = ev["data"]
        elif ev["event"] == "error":
            error_msg = ev["data"]["message"]
    if error_msg and not final_payload:
        raise RuntimeError(error_msg)
    return final_payload
