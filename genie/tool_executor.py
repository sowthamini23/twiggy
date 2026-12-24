from typing import Any, Dict

from mcp_server.auth.middleware import bind_user_context
from mcp_server.tools.commerce_tools import MCP_TOOL_FUNCTIONS

TOOL_LABELS: Dict[str, str] = {
    "search_restaurants": "Searching restaurants",
    "get_menu": "Fetching menu & checking safety",
    "add_to_cart": "Adding items to cart",
    "replace_cart_item": "Swapping in a safe dish",
    "view_cart": "Checking your cart",
    "preview_order": "Preparing order preview",
    "place_order": "Placing your order",
    "track_order": "Tracking order status",
    "cancel_order": "Cancelling order",
}


def execute_mcp_tool(user_id: str, tool_name: str, args: Dict[str, Any]) -> Dict[str, Any]:
    """Invoke one of the official MCP tools strictly scoped to the authenticated user."""
    fn = MCP_TOOL_FUNCTIONS.get(tool_name)
    if fn is None:
        return {"ok": False, "error": f"Unknown tool '{tool_name}'. Allowed tools: {list(MCP_TOOL_FUNCTIONS.keys())}"}

    safe_args = args or {}
    with bind_user_context(user_id):
        try:
            return fn(**safe_args)
        except TypeError as exc:
            return {"ok": False, "error": f"Invalid arguments for tool '{tool_name}': {exc}"}
        except Exception as exc:
            return {"ok": False, "error": f"Tool '{tool_name}' failed: {exc}"}


def summarize_tool_result(tool_name: str, result: Dict[str, Any]) -> str:
    if not result.get("ok"):
        return result.get("error") or f"{tool_name} failed"
    if tool_name == "search_restaurants":
        return f"Found {result.get('count', 0)} matching restaurant(s)"
    if tool_name == "get_menu":
        dishes = result.get("dishes") or []
        excluded = result.get("excluded_by_safety_count", 0)
        rest_name = (result.get("restaurant") or {}).get("name", "restaurant")
        return f"Loaded {len(dishes)} safe dish(es) from {rest_name}" + (f" ({excluded} filtered out for safety)" if excluded else "")
    if tool_name in ("add_to_cart", "replace_cart_item", "view_cart"):
        cart = result.get("cart") or {}
        count = cart.get("item_count", 0)
        total = cart.get("total", 0)
        return f"Cart has {count} item(s) · Total ₹{total:.2f}"
    if tool_name == "preview_order":
        preview = result.get("preview") or {}
        return f"Preview ready · Total ₹{preview.get('total', 0):.2f} · ETA {preview.get('eta_minutes', 0)} min"
    if tool_name == "place_order":
        order = result.get("order") or {}
        return f"Order {order.get('order_number', '')} placed · {order.get('status', 'PLACED')}"
    if tool_name == "track_order":
        order = result.get("order") or {}
        return f"Order {order.get('order_number', '')} is {order.get('status', '')}"
    if tool_name == "cancel_order":
        order = result.get("order") or {}
        return f"Order {order.get('order_number', '')} cancelled"
    return "Done"
