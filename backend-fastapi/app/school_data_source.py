import json
from time import monotonic
from typing import Any
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

CLASSES_CACHE_TTL_SECONDS = 300
CLASS_STUDENTS_CACHE_TTL_SECONDS = 120

_REMOTE_JSON_CACHE: dict[str, tuple[float, Any]] = {}


def fetch_school_classes(base_url: str, db_id: int) -> list[dict[str, Any]]:
    payload = fetch_remote_json(
        f"{base_url.rstrip('/')}/school_chosen/{db_id}",
        ttl_seconds=CLASSES_CACHE_TTL_SECONDS,
    )
    return parse_remote_classes(payload)


def fetch_class_students(base_url: str, db_id: int, class_id: int) -> list[dict[str, Any]]:
    payload = fetch_remote_json(
        f"{base_url.rstrip('/')}/class_students/{quote(str(class_id))}/{quote(str(db_id))}",
        ttl_seconds=CLASS_STUDENTS_CACHE_TTL_SECONDS,
    )
    return parse_remote_students(payload)


def fetch_remote_json(source_url: str, ttl_seconds: int) -> Any:
    cached_item = _REMOTE_JSON_CACHE.get(source_url)
    if cached_item is not None:
        cached_at, cached_payload = cached_item
        if monotonic() - cached_at <= ttl_seconds:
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
            payload = response.read().decode("utf-8", errors="ignore").strip()
    except URLError as error:
        raise RuntimeError("Imeshindikana kufikia source ya school data.") from error

    if not payload:
        return []

    try:
        parsed_payload = json.loads(payload)
    except json.JSONDecodeError:
        normalized_payload = payload.strip().strip(",")
        if not normalized_payload.startswith("["):
            normalized_payload = f"[{normalized_payload}]"
        parsed_payload = json.loads(normalized_payload)

    _REMOTE_JSON_CACHE[source_url] = (monotonic(), parsed_payload)
    return parsed_payload


def parse_remote_classes(payload: Any) -> list[dict[str, Any]]:
    items = ensure_list_payload(payload)
    classes: list[dict[str, Any]] = []

    for item in items:
        if not isinstance(item, dict):
            continue

        class_id = parse_int(
            item.get("id")
            or item.get("class_id")
            or item.get("initial_class")
            or item.get("value")
        )
        class_name = first_non_empty_string(
            item.get("class_name"),
            item.get("class"),
            item.get("name"),
            item.get("label"),
            item.get("stream_name"),
        )

        if class_id is None or class_name is None:
            continue

        classes.append({"id": class_id, "name": class_name})

    return dedupe_by_id(classes)


def parse_remote_students(payload: Any) -> list[dict[str, Any]]:
    items = ensure_list_payload(payload)
    students: list[dict[str, Any]] = []

    for item in items:
        if not isinstance(item, dict):
            continue

        external_row_id = parse_int(
            item.get("id")
            or item.get("student_row_id")
            or item.get("student_id")
            or item.get("admission_no")
        )
        external_student_code = first_non_empty_string(
            item.get("student_id"),
            item.get("admission_no"),
            item.get("admission_number"),
            item.get("registration_number"),
            item.get("student_code"),
        )
        full_name = first_non_empty_string(
            item.get("full_name"),
            item.get("name"),
            item.get("student_name"),
            build_name_from_parts(item),
        )

        students.append(
            {
                "external_row_id": external_row_id,
                "external_student_code": external_student_code,
                "name": full_name,
                "raw": item,
            }
        )

    return students


def ensure_list_payload(payload: Any) -> list[Any]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in ("data", "classes", "students", "results"):
            value = payload.get(key)
            if isinstance(value, list):
                return value
        return [payload]
    return []


def build_name_from_parts(item: dict[str, Any]) -> str | None:
    parts = [
        first_non_empty_string(item.get("first_name")),
        first_non_empty_string(item.get("middle_name")),
        first_non_empty_string(item.get("last_name")),
    ]
    name = " ".join(part for part in parts if part)
    return name or None


def first_non_empty_string(*values: Any) -> str | None:
    for value in values:
        if value is None:
            continue
        normalized = " ".join(str(value).split()).strip()
        if normalized:
            return normalized
    return None


def parse_int(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(str(value).strip())
    except ValueError:
        return None


def dedupe_by_id(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen_ids: set[int] = set()
    deduped: list[dict[str, Any]] = []

    for item in items:
        item_id = item.get("id")
        if not isinstance(item_id, int) or item_id in seen_ids:
            continue
        seen_ids.add(item_id)
        deduped.append(item)

    return deduped
