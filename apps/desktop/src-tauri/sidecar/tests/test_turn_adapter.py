from __future__ import annotations

import asyncio
from typing import Any

import pytest

from sidecar import agent_service


class _FakeAdapter:
    def __init__(self) -> None:
        self.closed = 0

    async def aclose(self) -> None:
        self.closed += 1


def test_one_provider_client_per_turn(monkeypatch: pytest.MonkeyPatch) -> None:
    created: list[_FakeAdapter] = []

    def fake_create(provider: str, **_: Any) -> _FakeAdapter:
        assert provider == "openai-compatible"
        created.append(_FakeAdapter())
        return created[-1]

    monkeypatch.setattr(agent_service, "create_adapter", fake_create)
    adapters = agent_service._TurnAdapter(
        {"provider": "openai-compatible", "baseUrl": "http://127.0.0.1:1/v1"}, None
    )
    first = adapters.get()
    assert adapters.get() is first
    assert adapters.get() is first

    asyncio.run(adapters.aclose())
    asyncio.run(adapters.aclose())
    assert len(created) == 1
    assert first.closed == 1


def test_no_client_is_created_when_the_turn_never_calls_the_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        agent_service, "create_adapter", lambda *_, **__: pytest.fail("client créé")
    )
    asyncio.run(agent_service._TurnAdapter({"provider": "ollama"}, None).aclose())
