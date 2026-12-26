# Twiggy + Genie — AI Food Ordering Platform

**Twiggy** is a full-stack food commerce platform featuring **Genie**, an AI-powered conversational ordering assistant built on **Gemini function calling** and a genuine **remote MCP server** (Streamable HTTP + Bearer JWT auth).

External MCP-compatible AI assistants (Claude, ChatGPT, Gemini, MCP Inspector) and Twiggy's own Genie web app both operate over the **exact same 9 official MCP tools**, with every dietary, allergen, budget, closed-restaurant, prompt-injection, and confirmation-ID guardrail enforced strictly in backend code.

---

## Features

- **120 restaurants & 3,000 dishes** imported from `twiggy_genie_v1` with original IDs preserved (`R001`–`R120`, `D0001`–`D3000`).
- **JWT Auth & User Profiles**: registration, login (`bcrypt` hashing), dietary preferences (`veg`, `jain`, `eggetarian`, `nonveg`), normalized allergen exclusions, saved addresses, and default budget.
- **Evaluation-only Token Endpoint**: `POST /api/eval/token` creates a fresh user + profile + Bearer token on every call (works directly with REST and `/mcp`).
- **Complete Commerce Backend**: restaurant/menu search & filtering, single-restaurant cart with live taxes/fees, deterministic Haversine delivery ETA (`prep_minutes + travel_minutes`), order preview/place/track/cancel.
- **Remote MCP Server (`/mcp`)**: official Python MCP SDK (`FastMCP`), Streamable HTTP transport, Bearer JWT auth, per-user `ContextVar` isolation, and all 9 tools with typed input/output JSON schemas and structured results.
- **Genie AI Agent**: Gemini function calling with multi-turn DB-backed conversations, clarifying questions, mandatory preview + explicit confirmation, prompt-injection defense, and SSE streaming.
- **Order Lifecycle & Live Simulator**: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` with strict cancellation rules (`PLACED`/`ACCEPTED` only) and real-time SSE tracking.
- **Modern React Web App**: 3-column responsive layout (sidebar, Genie chat with visible tool-call traces + dish/preview cards, live cart panel), Restaurants browser, Order History with timeline stepper, and Profile & Safety Settings.
- **Gemini Nutrition Estimate**: the cart sends only dish names, cuisine, vegetarian type, and quantity to the existing Gemini backend. Gemini returns approximate per-100 g nutrient values and a quantity-weighted 0–100 estimate; these are AI estimates, not verified nutrition labels or medical advice.
- **Order Notifications**: in-app alerts cover placement, every simulator status transition, and cancellation; users can opt in to matching browser notifications from Order History.

### Feature Status

| Feature | Status | Verification |
|---|---|---|
| Auth, profiles, restaurants, cart, and order lifecycle | Implemented | Backend pytest suite |
| Authenticated Streamable HTTP MCP server | Implemented; 9 tools | MCP protocol integration tests |
| Genie multi-turn ordering and confirmation gate | Implemented | Automated tests and the historical live evaluation below |
| Group cart sharing | Implemented | Backend security test |
| AI nutrition estimates | Implemented; estimates only | Nutrition tests; Gemini API required at runtime |
| Live order status and notifications | Implemented | Simulator/API and frontend build |
| Live deployment | Available | Public frontend and backend health check verified 2026-12-26 |

---

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide React, Server-Sent Events (SSE)
- **Backend**: Python 3.13, FastAPI, SQLAlchemy 2, PostgreSQL 18, Pydantic v2, PyJWT, bcrypt, sse-starlette
- **MCP Server**: Official Python MCP SDK (`mcp==1.9.4`), Streamable HTTP transport
- **AI Agent**: Google Gemini API (`google-genai==1.66.0`), function calling
- **Testing & Eval**: Pytest, HTTPX, custom end-to-end eval script (`evaluation/run_evals.py`)

---

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── auth/            # bcrypt hashing, JWT create/verify, FastAPI deps
│   │   ├── database/        # SQLAlchemy engine, session, idempotent seed script
│   │   ├── models/          # 14 normalized SQLAlchemy models
│   │   ├── routes/          # auth, profile, restaurants, cart, orders, chat
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── services/        # guardrails, eta, pricing, restaurants, cart, nutrition, orders, simulator
│   │   ├── config.py
│   │   └── main.py          # FastAPI app mounting REST APIs + /mcp
│   ├── tests/               # conftest, test_commerce, test_security, test_mcp
│   └── requirements.txt
├── mcp_server/
│   ├── auth/middleware.py   # Bearer JWT ASGI middleware + ContextVar isolation
│   ├── tools/commerce_tools.py  # All 9 typed MCP tool implementations
│   └── server.py            # FastMCP Streamable HTTP server (/mcp)
├── genie/
│   ├── agent.py             # Gemini function-calling agent with SSE streaming
│   ├── conversation.py      # DB-backed multi-turn conversation store
│   ├── prompts.py           # Hardened system prompt (anti-injection + safety rules)
│   └── tool_executor.py     # Invokes the exact 9 MCP tools
├── frontend/
│   ├── src/
│   │   ├── cart/            # Live cart panel
│   │   ├── chat/            # GenieChat, ChatMessage, ToolTrace
│   │   ├── components/      # Sidebar, DietBadge, OrderPreviewModal, order status toast
│   │   ├── hooks/           # useAuth
│   │   ├── pages/           # AuthPage, RestaurantsPage, OrdersPage, ProfilePage
│   │   └── services/        # API/SSE helpers + browser order notifications
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── dataset/twiggy_genie_v1/ # 120 restaurants, 3,000 dishes, 40 sample intents
├── evaluation/
│   ├── run_evals.py         # Real end-to-end evaluation harness
│   └── reports/
├── render.yaml
├── .env.example
├── ARCHITECTURE.md
└── README.md
```

---

## Setup & Local Startup

### 1. Configure Environment Variables
Copy `.env.example` to `.env` at the repository root and set your values:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL` — e.g. `postgresql+psycopg://postgres@localhost:5432/twiggy_genie` (or Neon/Supabase PostgreSQL URL)
- `JWT_SECRET_KEY` — long random string
- `GEMINI_API_KEY` — your Google Gemini API key (required for live Genie responses & `run_evals.py`)
- `GEMINI_MODEL` — defaults to `gemini-3.5-flash-lite`
- `ENABLE_EVAL_ENDPOINT` — `true` for evaluation environments
- `ALLOWED_ORIGINS` — comma-separated browser origins (e.g. `http://localhost:5173`); `CORS_ORIGINS` remains supported for compatibility
- `ORDER_STEP_SECONDS` — interval for automatic order status simulator (default `15`)

Set `JWT_SECRET_KEY` to a random value of at least 32 characters before deployment. Generate one with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Development generates a fresh, process-local key when `JWT_SECRET_KEY` is omitted; tokens from that run expire when the backend restarts. Production refuses to start without an explicitly configured non-placeholder key.

### 2. Backend & Python Environment
```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### 3. Database Setup & Dataset Seed
Ensure PostgreSQL is running and create the database `twiggy_genie`, then run the idempotent seeder:

```powershell
createdb twiggy_genie
backend\.venv\Scripts\python.exe -m backend.app.database.seed
```
Expected output:
```text
Seed complete: {'restaurants': 120, 'dishes': 3000, 'skipped': 0}
```

### 4. Start the Backend + Mounted MCP Server
```powershell
backend\.venv\Scripts\uvicorn.exe backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```
- REST API: `http://localhost:8000`
- Swagger Docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`
- Remote MCP endpoint: `http://localhost:8000/mcp/`

*(Optional)* Standalone MCP server on port `8001`:
```powershell
backend\.venv\Scripts\python.exe -m mcp_server.server
```

### 5. Start the Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Test Logins

No shared or hard-coded demo credentials are published. For UI testing, create an account with **Create account** and then use **Sign in** with the credentials you chose. For REST/MCP evaluation, use the one-time account/token flow in [Evaluation Token Generation](#evaluation-token-generation-post-apievaltoken); it creates a fresh user and does not provide a reusable password. Keep `ENABLE_EVAL_ENDPOINT` disabled outside evaluation environments.

---

## Evaluation Token Generation (`POST /api/eval/token`)

Evaluation-only endpoint that creates a fresh isolated user and profile every time it is called and returns a valid Bearer JWT that works directly against both REST APIs and `/mcp/`.

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Chennai",
    "budget": 500
  }'
```

Response:
```json
{
  "token": "<jwt_bearer_token>",
  "user_id": "<uuid>",
  "email": "eval_xxxx@twiggy.local"
}
```

---

## Connecting MCP Inspector & External MCP Clients

### MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
- Transport: **Streamable HTTP**
- URL: `http://localhost:8000/mcp/` (or your deployed Render URL `/mcp/`)
- Header: `Authorization: Bearer <token-from-eval-or-login>`

### Example External MCP Client Config
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "transport": "streamable-http",
      "url": "http://localhost:8000/mcp/",
      "headers": {
        "Authorization": "Bearer <YOUR_BEARER_TOKEN>"
      }
    }
  }
}
```

### Exposed MCP Tools (9)
| Tool | Purpose |
|---|---|
| `search_restaurants` | Search/filter restaurants by cuisine, city, budget, diet, rating, ETA |
| `get_menu` | Retrieve safe menu filtered by diet, spice, price, ETA, allergens |
| `add_to_cart` | Validate open restaurant + diet + allergens, add dish to cart |
| `replace_cart_item` | Atomically swap a cart dish for a safe, validated replacement |
| `view_cart` | Return current cart items, GST, fees, ETA, and total |
| `preview_order` | Validate cart and issue expiring single-use backend `confirmation_id` |
| `place_order` | Atomically place order using verified `confirmation_id` and explicit confirmation (requires a second explicit confirmation if > ₹2,000) |
| `track_order` | Retrieve live status and status history |
| `cancel_order` | Cancel order only in `PLACED` or `ACCEPTED` states |

---

## Key REST API Endpoints

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/eval/token`
- **Profile**: `GET/PUT /api/profile`, `GET/POST /api/addresses`, `DELETE /api/addresses/{id}`, `GET/PUT /api/preferences`
- **Catalog**: `GET /api/restaurants`, `GET /api/restaurants/{id}`, `GET /api/restaurants/{id}/status`, `GET /api/restaurants/{id}/menu`, `GET /api/dishes`, `GET /api/dishes/{id}`
- **Cart**: `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/{dish_id}`, `DELETE /api/cart/items/{dish_id}`, `DELETE /api/cart`
- **Orders**: `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}/cancel`, `GET /api/orders/{id}/stream` (SSE)
- **Chat**: `POST /api/chat/stream` (SSE), `GET /api/conversations`, `GET /api/conversations/{id}`, `DELETE /api/conversations/{id}`

---

## Running Tests & Evaluations

### Automated Test Suite (Pytest)
```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```
Covers dataset seeding (`120` restaurants, `3,000` dishes), auth & `/api/eval/token`, deterministic ETA, cart pricing, order lifecycle & cancellation rules, dietary & allergen fail-closed enforcement, closed-restaurant blocking, confirmation ID security (forged, cross-user, invalidated, expired, replay, > ₹2,000 threshold), prompt-injection sanitization across all 8 injected restaurants, and real Streamable HTTP `/mcp/` tool execution.

### End-to-End Evaluation Framework (25+ Sample Intents)
Runs 25 real Gemini scenarios by default (40 are available), including a persisted two-turn follow-up. It uses the configured database, so set `DATABASE_URL` to an isolated evaluation database before running it. The script explicitly refuses to fabricate results when `GEMINI_API_KEY` is missing.

```powershell
backend\.venv\Scripts\python.exe -m evaluation.run_evals --limit 25
```
Reports are written to `evaluation/reports/latest.json` and timestamped JSON files. They include task success, dietary/allergen/budget/confirmation/closed-restaurant/prompt-injection violations, average tool calls, latency, and estimated API cost. Safety expectations and successful preview/confirmation behavior are checked against actual tool results and persisted cart/order contents. Live eval runs pace model calls and retry transient 429/503/disconnect errors to reduce free-tier quota failures.

### AI Usage Log

Genie sends the user's current request, relevant profile/preferences and conversation context, and commerce-tool results to Google Gemini for conversational responses and tool selection. The nutrition feature sends dish names, cuisine, vegetarian type, and quantity for approximate estimates. Do not treat AI nutrition estimates as verified labels or medical advice. Chat responses and the evaluation report include model/token or estimated-cost metrics; the report is evaluation usage, not a complete production billing ledger.

**Latest recorded live evaluation (2026-12-24 19:17 UTC):** 25 cases, **25 passed (100%)**, with zero dietary, allergen, budget, confirmation, closed-restaurant, or prompt-injection violations. The report recorded 3.64 average tool calls, 21.54 s average latency, and $0.170635 estimated paid-tier API cost (actual free-tier billing may be zero). The "make it ten" high-value fixture uses a ₹5,000 profile budget so its expected preview above ₹2,000 is not blocked by a contradictory ₹400 profile default; runtime budget protections remain enforced. The evaluator also recognizes a clear alternative when the requested cuisine is unavailable. This is one historical live run, not a guarantee of deterministic LLM behavior. See [`evaluation/reports/latest.json`](evaluation/reports/latest.json).

**Current Local Verification Status:**
- Pytest automated suite (commerce, security, MCP, eval scoring): **`26 passed`**.
- Frontend production build (`vite build`): **Passed** (`1689 modules transformed`).
- Live Gemini LLM evaluation: **not rerun during this verification**; the latest recorded result is the historical 25/25 run above. The evaluator writes to `DATABASE_URL`, so use an isolated evaluation database before running it.

---

## Deployment

### Backend + MCP Server (Render)
Use the included [`render.yaml`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/render.yaml):
Render's Python runtime is pinned to Python 3.13.18 in [`render.yaml`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/render.yaml) and [`.python-version`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/.python-version) to match the pinned backend dependencies.
1. Create a PostgreSQL database on **Neon** or **Supabase**.
2. Deploy the repo to **Render** as a Web Service using `render.yaml`.
3. Configure `DATABASE_URL`, `GEMINI_API_KEY`, and `ALLOWED_ORIGINS` (comma-separated frontend origins). This project permits its stable Vercel alias and preview deployment host pattern.
4. Start command: `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`.

### Frontend (Vercel)
Use [`frontend/vercel.json`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/frontend/vercel.json):
1. Import the repo in **Vercel** with Root Directory set to `frontend`.
2. Set `API_URL` to your deployed Render backend URL (`VITE_API_BASE_URL` is also supported for older deployments).
3. Deploy.

See [`ARCHITECTURE.md`](file:///c:/Users/gunas/OneDrive/Desktop/acciojob/ARCHITECTURE.md) for deep technical details.

## Submission Checklist

- [x] Repository is public.
- [ ] Repository creation was after the brief unlocked. GitHub reports creation at **2026-12-24 16:26 UTC**; compare with the official unlock timestamp.
- [x] No live credentials are tracked; `.env` is ignored. A local scan of 13 commits and 1,069 tracked text blobs found no common live-token or private-key patterns.
- [x] Public frontend loads without an app login; backend health endpoint responded successfully (verified 2026-12-26).
- [x] README includes setup, environment template, safe test-access instructions, feature status, and AI usage/evaluation log.
- [x] Architecture document includes system diagram, data model, and trade-offs.
- [x] Required REST endpoints and all nine MCP tool names remain unchanged.
