# Twiggy + Genie — Architecture Document

This document explains the technical architecture, security invariants, and data flows of the **Twiggy + Genie AI Food Ordering Platform**.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
  User["User (Web UI)"] --> FE["React + Vite + Tailwind Frontend"]
  ExtAI["External MCP Clients<br/>(Claude / ChatGPT / Gemini / MCP Inspector)"] --> MCP["Remote MCP Server<br/>(/mcp Streamable HTTP + Bearer JWT)"]
  FE --> API["FastAPI Commerce & Chat API"]
  API --> Genie["Genie AI Agent<br/>(Gemini Function Calling)"]
  Genie --> ToolExec["MCP Tool Executor<br/>(Same 9 Official Tools)"]
  ToolExec --> MCPTools["mcp_server/tools/commerce_tools.py"]
  MCP --> AuthMW["MCPBearerAuthMiddleware<br/>(ContextVar user isolation)"]
  AuthMW --> MCPTools
  MCPTools --> Services["Backend Domain Services<br/>(guardrails, eta, pricing, cart, orders, simulator)"]
  API --> Services
  Services --> DB[("PostgreSQL 18<br/>(12+ Normalized Tables)")]
  Services --> SSE["SSE Event Broker<br/>(Live order & chat streams)"]
  SSE --> FE
```

**Core Design Principle — Zero Duplicate Commerce Logic:**
Both external MCP clients (via `/mcp`) and Twiggy's own Genie agent (via `genie/tool_executor.py`) execute the **exact same nine MCP tools** in `mcp_server/tools/commerce_tools.py`, which delegate directly to the validated backend services in `backend/app/services/`. The LLM never accesses the database directly and never creates or validates confirmation IDs.

---

## 2. Database Relationships

All tables are defined with SQLAlchemy ORM in [`backend/app/models/__init__.py`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/backend/app/models/__init__.py) with foreign keys, check constraints, unique constraints, indexes, and UTC timestamps.

```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--o{ addresses : owns
  users ||--|| user_preferences : has
  users ||--|| carts : owns
  users ||--o{ orders : places
  users ||--o{ order_confirmations : owns
  users ||--o{ conversations : owns
  restaurants ||--o{ dishes : serves
  carts ||--o{ cart_items : contains
  dishes ||--o{ cart_items : referenced_by
  orders ||--o{ order_items : contains
  orders ||--o{ order_status_history : logs
  restaurants ||--o{ orders : fulfills
  conversations ||--o{ conversation_messages : contains
```

### Key Constraints
- `restaurants.id` (`R001`–`R120`) and `dishes.id` (`D0001`–`D3000`) preserve the exact IDs from `twiggy_genie_v1`.
- `user_profiles.diet` is constrained to `('veg', 'nonveg', 'jain', 'eggetarian')`.
- `dishes.veg_type` is constrained to `('veg', 'egg', 'nonveg')`.
- `dishes.spice_level` supports `0`–`5` (reflecting the actual dataset distribution).
- `dishes.allergens` is nullable JSON; `NULL` is treated as **unsafe** (fail-closed) whenever a user has allergen restrictions.
- `orders.status` is constrained to `('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')`.
- `order_confirmations.status` is constrained to `('ACTIVE', 'USED', 'INVALIDATED', 'EXPIRED')`.
- `orders.confirmation_id` is unique to prevent duplicate orders from the same confirmation token.

---

## 3. Authentication Flow

1. **Registration (`POST /api/auth/register`)**: hashes password with `bcrypt`, creates `User`, `UserProfile`, default `Address` (city centroid coordinates), `UserPreference`, and empty `Cart`, then returns a signed JWT Bearer token (`HS256`).
2. **Login (`POST /api/auth/login`)**: verifies `bcrypt` password hash and returns a JWT Bearer token.
3. **Evaluation Token (`POST /api/eval/token`)**: evaluation-only endpoint that creates a brand-new isolated user + profile + address from `{diet, allergens, city, budget}` and returns `{token, user_id, email}`. Controlled by `ENABLE_EVAL_ENDPOINT`.
4. **REST & MCP Auth**: Both FastAPI (`get_current_user`) and `/mcp` (`MCPBearerAuthMiddleware`) validate the `Authorization: Bearer <token>` header against the database.

---

## 4. Commerce API & Deterministic Calculations

### Delivery ETA (`backend/app/services/eta.py`)
Zero randomness is used anywhere:
- Distance is computed via the Haversine formula between restaurant `(lat, lng)` and user delivery address `(lat, lng)` (with deterministic city centroid defaults for Bengaluru, Mumbai, Delhi, Hyderabad, Pune, and Chennai).
- `travel_minutes = max(5, round(distance_km * 3.5 + 4))`
- `eta_minutes = prep_minutes + travel_minutes` (for a cart, `max(prep_minutes of cart items) + travel_minutes`).

### Pricing (`backend/app/services/pricing.py`)
- `subtotal` = sum(`unit_price * quantity`)
- `tax` = 5% GST on subtotal (`round(subtotal * 0.05, 2)`)
- `delivery_fee` = ₹25 base for ≤ 2 km, +₹5 per additional km (capped at ₹69)
- `packaging_fee` = ₹15 flat per order
- `platform_fee` = ₹5 flat per order
- `total` = `round(subtotal + tax + delivery_fee + packaging_fee + platform_fee, 2)`

---

## 5. MCP Server Architecture

Implemented in [`mcp_server/`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/mcp_server/server.py) using the official Python MCP SDK (`FastMCP`, Streamable HTTP transport, `stateless_http=True`, `json_response=True`), mounted at `/mcp` and also runnable standalone on port `8001`. All tools publish typed input and output schemas and return both readable text and structured JSON results. The v1.9 SDK has no FastMCP output-schema API, so the project adds these protocol fields at the handler boundary while retaining SDK argument validation.

### User Isolation
`MCPBearerAuthMiddleware` verifies the Bearer JWT on every HTTP request and binds `user_id` into a Python `contextvars.ContextVar`. Every tool invocation reads `get_authenticated_user_id()` and opens a scoped SQLAlchemy session, making cross-user access impossible even under concurrent async requests.

### The 9 Official MCP Tools
1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `replace_cart_item`
5. `view_cart`
6. `preview_order`
7. `place_order`
8. `track_order`
9. `cancel_order`

---

## 6. Genie AI Agent Architecture

Implemented in [`genie/`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/genie/agent.py) using the official `google-genai` SDK (`gemini-3.5-flash-lite` configurable via `GEMINI_MODEL`).

- **Multi-turn context**: persisted in PostgreSQL (`conversations`, `conversation_messages`) and replayed cleanly into Gemini `contents`.
- **Confirmation gate**: `place_order` is blocked unless the current human turn is an explicit affirmative and the immediately preceding assistant turn contains a successful order preview. Model-generated booleans cannot authorize the web agent's order call.
- **Function calling**: Gemini receives `FunctionDeclaration` schemas for the exact 9 MCP tools.
- **SSE Streaming (`POST /api/chat/stream`)**: emits real events:
  - `conversation`: active conversation ID & title
  - `tool_start`: live tool execution label & args
  - `tool_result`: real tool outcome, summary, payload, and `cart_updated` flag
  - `delta`: streamed assistant message text
  - `done`: final persisted message, cart snapshot, preview/order objects, latency, token usage, and estimated USD cost
  - `error`: explicit error message (never fabricates responses if `GEMINI_API_KEY` is missing)

---

## 7. Confirmation ID Lifecycle

```mermaid
stateDiagram-v2
  [*] --> ACTIVE : preview_order() generates conf_<random> + SHA-256 snapshot hash
  ACTIVE --> USED : place_order() atomically verifies & consumes
  ACTIVE --> INVALIDATED : Any cart change (add/update/remove/clear)
  ACTIVE --> EXPIRED : TTL exceeded (10 mins default)
  USED --> [*]
  INVALIDATED --> [*]
  EXPIRED --> [*]
```

Every `confirmation_id`:
- Is generated strictly by backend code using `secrets.token_urlsafe(24)`.
- Is bound to `user_id`, `cart_id`, `cart_version`, and SHA-256 `cart_snapshot_hash`.
- Expires after `CONFIRMATION_TTL_MINUTES` (default 10 minutes).
- Is single-use (consumed inside an atomic transaction with `SELECT ... FOR UPDATE` on PostgreSQL).
- Is invalidated immediately whenever the cart changes.

---

## 8. Security & Guardrails (`backend/app/services/guardrails.py`)

| Guardrail | Enforcement Layer | Behavior |
|---|---|---|
| Dietary compatibility | `get_menu`, `add_to_cart`, `preview_order`, `place_order` | `veg` = veg only; `jain` = veg + `jain_friendly`; `eggetarian` = veg/egg; `nonveg` = all |
| Allergen protection | `get_menu`, `add_to_cart`, `preview_order`, `place_order` | Normalized matching (handles plurals/synonyms like `peanuts`→`peanut`, `tree nuts`→`tree_nut`, `prawns`→`shellfish`). Missing/null allergen metadata **fails closed**. |
| Closed restaurants | `add_to_cart`, `preview_order`, `place_order` | Rejects any dish from restaurants with `is_open: false`. |
| Budget & ₹2,000 threshold | `add_to_cart`, `replace_cart_item`, `preview_order`, `place_order`, Cart UI | A user-stated full-order budget is checked against the total after taxes and fees; cart mutations that exceed it roll back. Totals > ₹2,000 require a separate `high_value_confirmed=true` in addition to the confirmation ID. |
| Prompt injection defense | `sanitize_untrusted_text`, MCP `security_note`, Genie system prompt | Strips known injection payloads from restaurant descriptions (e.g., `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`), sets `untrusted_content_sanitized=true`, and instructs the LLM to treat all catalog text as untrusted data. |
| User isolation | REST deps, `MCPBearerAuthMiddleware`, SQL filters | Every cart, order, address, conversation, and confirmation query is filtered by `user_id`. |

---

## 9. Order Lifecycle & Real-Time Simulator

```mermaid
stateDiagram-v2
  PLACED --> ACCEPTED : Automatic simulator
  ACCEPTED --> PREPARING : Automatic simulator
  PREPARING --> OUT_FOR_DELIVERY : Automatic simulator
  OUT_FOR_DELIVERY --> DELIVERED : Automatic simulator
  PLACED --> CANCELLED : User cancel allowed
  ACCEPTED --> CANCELLED : User cancel allowed
```

- All transitions are validated against `VALID_TRANSITIONS` in `backend/app/services/orders.py`.
- Cancellation is permitted **only** in `PLACED` or `ACCEPTED` states; attempts in `PREPARING`, `OUT_FOR_DELIVERY`, or `DELIVERED` return HTTP `400`.
- `backend/app/services/simulator.py` advances active orders automatically every `ORDER_STEP_SECONDS` (default 15 s), records every step in `order_status_history`, and broadcasts updates to subscribers of `GET /api/orders/{order_id}/stream` (SSE).

---

## 10. Architecture Trade-offs

- **Shared FastAPI process for REST and MCP:** mounting MCP beside the REST API lets both interfaces reuse the same domain services and deployment configuration. The trade-off is shared process capacity and release cadence; MCP cannot be scaled independently without extracting it into a separate service.
- **Backend-enforced guardrails with an LLM interface:** Gemini handles natural-language understanding and tool selection, while backend services make the safety and commerce decisions. This limits model authority but does not remove model latency, provider availability, or response variability.
- **Deterministic ETA and pricing:** local calculations are reproducible and do not depend on a maps or delivery-provider API. They are estimates and do not account for live traffic, weather, or real courier supply.
- **JSON for flexible user/catalog attributes:** JSON fields simplify storing allergens and evolving preference lists. The trade-off is weaker relational constraints and less convenient querying than normalized association tables.
- **SQLite tests and PostgreSQL deployment:** SQLite keeps the test suite self-contained; production uses PostgreSQL for concurrent service use. Database-specific locking behavior still requires PostgreSQL deployment validation.
