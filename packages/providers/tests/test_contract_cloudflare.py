from __future__ import annotations

import json
from typing import Any

import httpx
import pytest

from providers import (
    AuthError,
    ChatRequest,
    CloudflareWorkersAIAdapter,
    InvalidRequest,
    ModelNotFound,
    QuotaExceeded,
    capabilities_for,
    catalog,
    create_adapter,
)

ACCOUNT = "0123456789abcdef0123456789abcdef"
BASE = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/ai/v1"


def _model(name: str, **props: Any) -> dict[str, Any]:
    return {
        "name": name,
        "task": {"name": "Text Generation"},
        "properties": [{"property_id": key, "value": value} for key, value in props.items()],
    }


PRICE = [
    {"unit": "per M input tokens", "price": 0.27, "currency": "USD"},
    {"unit": "per M output tokens", "price": 0.85, "currency": "USD"},
]

CATALOG = [
    _model("@cf/zzz/sans-outils", context_window="8000"),
    _model("@cf/aaa/retire", function_calling="true", planned_deprecation_date="2026-12-01"),
    _model("@cf/openai/gpt-oss-20b", function_calling="true", context_window="128000"),
    _model(
        "@cf/meta/llama-4-scout-17b-16e-instruct",
        function_calling="true",
        context_window="131000",
        price=PRICE,
    ),
    _model("@cf/bbb/autre", function_calling="true", reasoning="true"),
]


def _client(handler: Any) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def test_catalog_exposes_cloudflare_template() -> None:
    entry = next(item for item in catalog() if item["id"] == "cloudflare")
    assert entry["kind"] == "cloudflare"
    assert entry["requiresKey"] is True
    assert "{account_id}" in entry["baseUrl"]
    assert entry["defaultModel"] == "@cf/meta/llama-4-scout-17b-16e-instruct"


def test_account_id_is_required_and_checked() -> None:
    with pytest.raises(InvalidRequest, match="Account ID Cloudflare manquant"):
        create_adapter("cloudflare", api_key="token")
    with pytest.raises(InvalidRequest, match="Account ID Cloudflare invalide"):
        create_adapter(
            "cloudflare",
            base_url="https://api.cloudflare.com/client/v4/accounts/mon-compte/ai/v1",
            api_key="token",
        )
    adapter = create_adapter("workers-ai", base_url=BASE, api_key="token")
    assert isinstance(adapter, CloudflareWorkersAIAdapter)


async def test_models_come_from_the_native_catalog() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        assert request.headers["authorization"] == "Bearer token"
        return httpx.Response(200, json={"success": True, "result": CATALOG})

    async with _client(handler) as client:
        adapter = CloudflareWorkersAIAdapter("cloudflare", BASE, "token", client=client)
        models = await adapter.list_models()
        result = await adapter.test_connection()

    assert seen[0].url.path == f"/client/v4/accounts/{ACCOUNT}/ai/models/search"
    assert seen[0].url.params["task"] == "Text Generation"
    # Outils obligatoires, modèles retirés exclus, modèles vérifiés en tête.
    assert [model.id for model in models] == [
        "@cf/meta/llama-4-scout-17b-16e-instruct",
        "@cf/openai/gpt-oss-20b",
        "@cf/bbb/autre",
    ]
    scout = models[0].capabilities
    assert scout.native_tools is True
    assert scout.context_window == 131_000
    assert scout.input_price_per_million == 0.27
    assert scout.output_price_per_million == 0.85
    assert models[2].capabilities.reasoning is True
    assert result.ok is True


async def test_chat_uses_the_openai_compatible_endpoint() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == f"/client/v4/accounts/{ACCOUNT}/ai/v1/chat/completions"
        body = json.loads(request.content)
        assert body["model"] == "@cf/meta/llama-4-scout-17b-16e-instruct"
        assert body["stream"] is True
        chunks = [
            {"choices": [{"delta": {"content": "Bonjour"}}]},
            {"choices": [{"delta": {}, "finish_reason": "stop"}]},
        ]
        content = "".join(f"data: {json.dumps(chunk)}\n\n" for chunk in chunks) + "data: [DONE]\n\n"
        return httpx.Response(
            200, headers={"content-type": "text/event-stream"}, content=content.encode()
        )

    async with _client(handler) as client:
        adapter = CloudflareWorkersAIAdapter("cloudflare", BASE, "token", client=client)
        request = ChatRequest(
            model="@cf/meta/llama-4-scout-17b-16e-instruct",
            messages=[{"role": "user", "content": "salut"}],
        )
        events = [event async for event in adapter.chat(request)]
    assert events[0].text == "Bonjour"


@pytest.mark.parametrize(
    ("status", "errors", "expected"),
    [
        (400, [{"code": 9106, "message": "Authentication failed (status: 400)"}], AuthError),
        (
            400,
            [{"message": "AiError: Model has been deprecated: @cf/qwen/qwen3-30b-a3b-fp8"}],
            ModelNotFound,
        ),
        (
            429,
            [{"code": 4006, "message": "you have used up your daily free allocation"}],
            QuotaExceeded,
        ),
    ],
)
async def test_cloudflare_errors_are_readable(
    status: int, errors: list[dict[str, Any]], expected: type[Exception]
) -> None:
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(status, json={"success": False, "errors": errors, "result": None})

    async with _client(handler) as client:
        adapter = CloudflareWorkersAIAdapter("cloudflare", BASE, "token", client=client)
        with pytest.raises(expected) as captured:
            await adapter.list_models()
    assert "token" not in str(captured.value)
    # Ni un token refusé ni un quota épuisé ne justifient une nouvelle tentative.
    assert calls == 1


def test_cost_tracking_knows_verified_models() -> None:
    capabilities = capabilities_for("cloudflare", "@cf/openai/gpt-oss-120b")
    assert capabilities.native_tools is True
    assert capabilities.input_price_per_million == 0.35
    assert capabilities.output_price_per_million == 0.75
