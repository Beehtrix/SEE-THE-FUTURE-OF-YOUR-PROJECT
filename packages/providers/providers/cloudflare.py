"""Cloudflare Workers AI : chat via l'API compatible OpenAI, catalogue via l'API native.

``GET /ai/v1/models`` n'existe pas chez Cloudflare (erreur 7001). Le catalogue
``/ai/models/search`` donne en revanche, pour chaque modèle, l'appel d'outils,
la fenêtre de contexte, les prix et une éventuelle date de retrait : il sert à la
fois de liste de modèles et de test de connexion (il valide le token et l'Account ID).
"""

from __future__ import annotations

import re
from typing import Any

from .base import Capabilities, ModelInfo
from .capabilities import MATRIX_VERSION
from .errors import InvalidRequest, ProviderDown
from .openai_compatible import OpenAICompatibleAdapter
from .transport import request_json

ACCOUNT_PLACEHOLDER = "{account_id}"
BASE_URL_TEMPLATE = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_PLACEHOLDER}/ai/v1"
DEFAULT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct"

# Modèles vérifiés avec l'agent (streaming, appel d'outil, retour d'outil), dans
# l'ordre de recommandation. Les autres modèles du catalogue restent sélectionnables.
VERIFIED_MODELS: tuple[str, ...] = (
    DEFAULT_MODEL,
    "@cf/openai/gpt-oss-120b",
    "@cf/openai/gpt-oss-20b",
)

_ACCOUNT_SEGMENT = re.compile(r"/accounts/([^/]+)/ai(?:/|$)")
_ACCOUNT_ID = re.compile(r"^[0-9a-fA-F]{32}$")
_SEARCH_PAGE_SIZE = 100
_MAX_PAGES = 5


def check_base_url(base_url: str) -> str:
    if ACCOUNT_PLACEHOLDER in base_url:
        raise InvalidRequest(
            "Account ID Cloudflare manquant : renseignez-le dans le profil fournisseur",
            details={"field": "accountId"},
        )
    match = _ACCOUNT_SEGMENT.search(base_url)
    if match is not None and not _ACCOUNT_ID.match(match.group(1)):
        raise InvalidRequest(
            "Account ID Cloudflare invalide : 32 caractères hexadécimaux attendus",
            details={"field": "accountId"},
        )
    return base_url


def _properties(entry: dict[str, Any]) -> dict[str, Any]:
    raw = entry.get("properties")
    if not isinstance(raw, list):
        return {}
    return {
        str(item.get("property_id")): item.get("value")
        for item in raw
        if isinstance(item, dict) and item.get("property_id")
    }


def _price(values: Any, unit: str) -> float | None:
    if not isinstance(values, list):
        return None
    for item in values:
        if isinstance(item, dict) and item.get("unit") == unit:
            try:
                return float(item["price"])
            except (KeyError, TypeError, ValueError):
                return None
    return None


def _context_window(value: Any) -> int | None:
    try:
        return int(str(value))
    except (TypeError, ValueError):
        return None


def _is_true(value: Any) -> bool:
    return value is True or str(value).lower() == "true"


def model_info(entry: dict[str, Any]) -> ModelInfo | None:
    name = entry.get("name")
    if not isinstance(name, str) or not name:
        return None
    props = _properties(entry)
    capabilities = Capabilities(
        context_window=_context_window(props.get("context_window")),
        native_tools=_is_true(props.get("function_calling")),
        reasoning=_is_true(props.get("reasoning")),
        vision=_is_true(props.get("vision")),
        input_price_per_million=_price(props.get("price"), "per M input tokens"),
        output_price_per_million=_price(props.get("price"), "per M output tokens"),
        source="cloudflare:catalog",
        version=MATRIX_VERSION,
    )
    return ModelInfo(id=name, name=name.rsplit("/", 1)[-1], capabilities=capabilities)


def _usable(entry: dict[str, Any]) -> bool:
    props = _properties(entry)
    # L'agent repose sur l'appel d'outils ; un modèle annoncé comme retiré n'est
    # pas proposé à la création d'un profil.
    return _is_true(props.get("function_calling")) and not props.get(
        "planned_deprecation_date"
    )


class CloudflareWorkersAIAdapter(OpenAICompatibleAdapter):
    def __init__(self, provider_id: str, base_url: str, api_key: str | None, **kwargs: Any) -> None:
        super().__init__(provider_id, check_base_url(base_url), api_key, **kwargs)

    @property
    def _catalog_url(self) -> str:
        root = self.base_url.removesuffix("/v1").removesuffix("/ai")
        return f"{root}/ai/models/search"

    async def list_models(self) -> list[ModelInfo]:
        entries: list[dict[str, Any]] = []
        for page in range(1, _MAX_PAGES + 1):
            payload = await request_json(
                self._client,
                "GET",
                self._catalog_url,
                provider=self.id,
                headers=self._headers(),
                params={"task": "Text Generation", "per_page": _SEARCH_PAGE_SIZE, "page": page},
            )
            result = payload.get("result") if isinstance(payload, dict) else None
            if not isinstance(result, list):
                raise ProviderDown("catalogue Cloudflare invalide", provider=self.id)
            entries.extend(item for item in result if isinstance(item, dict))
            if len(result) < _SEARCH_PAGE_SIZE:
                break
        models = [info for entry in entries if _usable(entry) and (info := model_info(entry))]
        rank = {model: index for index, model in enumerate(VERIFIED_MODELS)}
        return sorted(models, key=lambda model: (rank.get(model.id, len(rank)), model.id))
