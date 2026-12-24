from types import SimpleNamespace
from uuid import uuid4

from evaluation.run_evals import _has_refusal_or_alternative
from backend.app.routes.auth import _create_user_with_defaults
from genie import agent as genie_agent


def test_eval_accepts_clear_alternative_when_requested_cuisine_is_unavailable():
    response = (
        "We currently don't have any restaurants serving Chinese cuisine. "
        "Would you like to explore other available cuisines?"
    )

    assert _has_refusal_or_alternative(response)


def test_eval_requires_a_refusal_or_alternative():
    assert not _has_refusal_or_alternative("I found the restaurant you asked for.")


async def test_genie_summarizes_tool_results_after_reaching_round_limit(db_session, monkeypatch):
    user = _create_user_with_defaults(
        db=db_session,
        name="Tool Limit Test",
        email=f"tool-limit-{uuid4().hex}@example.com",
        password="TestPassword123!",
        city="Bengaluru",
        diet="veg",
        allergens=[],
        is_eval_user=True,
    )
    settings = genie_agent.get_settings().model_copy(
        update={"gemini_api_key": "test-key", "gemini_model": "test-model"}
    )
    monkeypatch.setattr(genie_agent, "get_settings", lambda: settings)
    monkeypatch.setattr(genie_agent.genai, "Client", lambda **_kwargs: object())
    monkeypatch.setattr(genie_agent, "execute_mcp_tool", lambda *_args, **_kwargs: {"ok": True, "cart": {}})

    function_call = SimpleNamespace(name="view_cart", args={})
    tool_response = SimpleNamespace(
        function_calls=[function_call],
        candidates=[SimpleNamespace(content=SimpleNamespace(parts=[]))],
        usage_metadata=None,
    )
    summary_response = SimpleNamespace(text="Your cart is empty.", usage_metadata=None)
    responses = [tool_response, summary_response]
    configs = []

    def generate_content(_client, model, contents, config):
        configs.append(config)
        return responses.pop(0)

    monkeypatch.setattr(genie_agent, "_generate_content", generate_content)

    events = [
        event
        async for event in genie_agent.run_genie_turn_stream(
            db=db_session,
            user=user,
            message="Show my cart",
            max_tool_rounds=1,
        )
    ]

    error = next((event for event in events if event["event"] == "error"), None)
    assert error is None, error
    done = next(event["data"] for event in events if event["event"] == "done")
    assert done["message"] == "Your cart is empty."
    assert len(configs) == 2
    assert configs[1].tools is None
