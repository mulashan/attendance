import json
from time import monotonic
from typing import Any
from urllib.error import URLError
from urllib.request import Request, urlopen

INSTITUTIONS_CACHE_TTL_SECONDS = 300

_REMOTE_INSTITUTIONS_CACHE: dict[str, tuple[float, list[dict[str, Any]]]] = {}


def fetch_remote_institutions(source_url: str) -> list[dict[str, Any]]:
    cached_item = _REMOTE_INSTITUTIONS_CACHE.get(source_url)
    if cached_item is not None:
        cached_at, cached_payload = cached_item
        if monotonic() - cached_at <= INSTITUTIONS_CACHE_TTL_SECONDS:
            return cached_payload

    request = Request(
        source_url,
        headers={
            "Accept": "application/json",
            "User-Agent": "student-attendance-backend/1.0",
        },
    )

    try:
        with urlopen(request, timeout=15) as response:
            payload = response.read().decode("utf-8", errors="ignore")
    except URLError as error:
        raise RuntimeError("Imeshindikana kufikia source ya institutions.") from error

    institutions = _parse_remote_payload(payload)
    if not institutions:
        raise RuntimeError("Source ya institutions haikurudisha records halali.")

    _REMOTE_INSTITUTIONS_CACHE[source_url] = (monotonic(), institutions)
    return institutions


def get_remote_institution_by_db_id(source_url: str, db_id: int) -> dict[str, Any] | None:
    institutions = fetch_remote_institutions(source_url)

    for institution in institutions:
        if int(institution["db_id"]) == db_id:
            return institution

    return None


def _parse_remote_payload(payload: str) -> list[dict[str, Any]]:
    cleaned_payload = payload.strip()
    if not cleaned_payload:
        return []

    parsed_payload: Any

    try:
        parsed_payload = json.loads(cleaned_payload)
    except json.JSONDecodeError:
        normalized_payload = cleaned_payload.strip().strip(",")
        if not normalized_payload.startswith("["):
            normalized_payload = f"[{normalized_payload}]"
        parsed_payload = json.loads(normalized_payload)

    if isinstance(parsed_payload, dict):
        if isinstance(parsed_payload.get("institutions"), list):
            items = parsed_payload["institutions"]
        else:
            items = [parsed_payload]
    elif isinstance(parsed_payload, list):
        items = parsed_payload
    else:
        return []

    institutions: list[dict[str, Any]] = []

    for item in items:
        if not isinstance(item, dict):
            continue

        db_id_raw = item.get("db_id") or item.get("id")
        name_raw = item.get("instituition") or item.get("institution") or item.get("name")

        if db_id_raw in (None, "") or not name_raw:
            continue

        try:
            db_id = int(str(db_id_raw).strip())
        except ValueError:
            continue

        name = str(name_raw).strip()
        db_name_raw = item.get("db_name")
        db_name = str(db_name_raw).strip() if db_name_raw else None

        institutions.append(
            {
                "db_id": db_id,
                "db_name": db_name,
                "name": name,
            }
        )

    return institutions
