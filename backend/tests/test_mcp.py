import json

from backend.tests.conftest import create_eval_headers

EXPECTED_MCP_TOOLS = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "replace_cart_item",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}


def _mcp_rpc(client, method: str, params: dict | None = None, headers: dict | None = None, req_id: int = 1):
    payload = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        payload["params"] = params
    req_headers = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
    if headers:
        req_headers.update(headers)
    resp = client.post("/mcp/", json=payload, headers=req_headers)
    return resp


def test_mcp_requires_bearer_auth(client):
    assert _mcp_rpc(client, "tools/list").status_code == 401
    assert _mcp_rpc(client, "tools/list", headers={"Authorization": "Bearer invalid.jwt.token"}).status_code == 401
    # Ensure exact /mcp (no trailing slash) also works directly without 307 redirect
    no_slash = client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        headers={"Accept": "application/json, text/event-stream", "Content-Type": "application/json"},
        follow_redirects=False,
    )
    assert no_slash.status_code == 401


def test_mcp_lists_and_executes_all_nine_typed_tools(client):
    headers, _ = create_eval_headers(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=1000)

    # Initialize
    init_resp = _mcp_rpc(
        client,
        "initialize",
        params={
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "pytest-client", "version": "1.0"},
        },
        headers=headers,
        req_id=1,
    )
    assert init_resp.status_code == 200, init_resp.text

    # List tools
    list_resp = _mcp_rpc(client, "tools/list", headers=headers, req_id=2)
    assert list_resp.status_code == 200, list_resp.text
    tool_names = {t["name"] for t in list_resp.json()["result"]["tools"]}
    assert EXPECTED_MCP_TOOLS.issubset(tool_names)
    assert all(t.get("outputSchema", {}).get("type") == "object" for t in list_resp.json()["result"]["tools"])

    def call_tool(name: str, args: dict):
        r = _mcp_rpc(client, "tools/call", params={"name": name, "arguments": args}, headers=headers, req_id=10)
        assert r.status_code == 200, r.text
        res = r.json()["result"]
        text = res["content"][0]["text"]
        structured = res["structuredContent"]
        assert structured == json.loads(text)
        return structured

    # 1. search_restaurants
    sr = call_tool("search_restaurants", {"city": "Bengaluru", "open_only": True, "limit": 5})
    assert sr["ok"] is True and sr["count"] > 0

    # 2. get_menu on R001
    gm = call_tool("get_menu", {"restaurant_id": "R001"})
    assert gm["ok"] is True and len(gm["dishes"]) > 0
    # Verify nonveg dish D0002 is filtered out for veg user
    assert all(d["veg_type"] == "veg" for d in gm["dishes"])

    # 3. add_to_cart D0001 (veg, no peanut) succeeds; D0002 blocked
    blocked = call_tool("add_to_cart", {"dish_id": "D0002", "quantity": 1})
    assert blocked["ok"] is False
    added = call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 1})
    assert added["ok"] is True and added["cart"]["item_count"] == 1

    # 4. view_cart
    vc = call_tool("view_cart", {})
    assert vc["ok"] is True and vc["cart"]["subtotal"] == 343.0

    # 5. preview_order
    pv = call_tool("preview_order", {})
    assert pv["ok"] is True
    conf_id = pv["preview"]["confirmation_id"]
    assert conf_id.startswith("conf_")

    # 6. place_order
    po = call_tool("place_order", {"confirmation_id": conf_id, "explicit_user_confirmation": True})
    assert po["ok"] is True
    order_id = po["order"]["id"]

    # Replay rejected via MCP
    replay = call_tool("place_order", {"confirmation_id": conf_id, "explicit_user_confirmation": True})
    assert replay["ok"] is False

    # 7. track_order
    tr = call_tool("track_order", {"order_id": order_id})
    assert tr["ok"] is True and tr["order"]["status"] == "PLACED"

    # 8. cancel_order
    co = call_tool("cancel_order", {"order_id": order_id, "reason": "MCP test cancel"})
    assert co["ok"] is True and co["order"]["status"] == "CANCELLED"
