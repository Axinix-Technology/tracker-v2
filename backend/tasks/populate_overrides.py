import json
from typing import Any

from django.db import models
from django.http import QueryDict


_PATCHED = False


def _coerce_m2m_list(field: models.Field, key: str, val: Any) -> list[Any]:
    from populate_core.response.exceptions import ValidationError

    if not isinstance(val, list):
        raise ValidationError(
            f"Validation error for field '{key}': expected a list of IDs.",
            details={"field": key},
        )
    target = getattr(field, "target_field", None)
    coerced: list[Any] = []
    for item in val:
        if isinstance(item, bool):
            raise ValidationError(
                f"Validation error for field '{key}': boolean is not a valid relation ID.",
                details={"field": key},
            )
        coerced.append(target.to_python(item) if target is not None else item)
    return coerced


def _extract_multipart_body(query_dict: QueryDict, model_cls: type[models.Model] | None) -> dict[str, Any]:
    field_map: dict[str, models.Field] = {}
    if model_cls is not None:
        for f in model_cls._meta.get_fields():
            if hasattr(f, "name"):
                field_map[f.name] = f
            if getattr(f, "attname", None):
                field_map[f.attname] = f

    parsed: dict[str, Any] = {}
    for key in query_dict.keys():
        field = field_map.get(key)
        is_m2m = bool(field and getattr(field, "many_to_many", False))
        is_json = bool(field and isinstance(field, models.JSONField))

        if is_m2m:
            raw_list = query_dict.getlist(key)
            if len(raw_list) == 1 and isinstance(raw_list[0], str) and raw_list[0].strip().startswith("["):
                try:
                    decoded = json.loads(raw_list[0])
                    if isinstance(decoded, list):
                        parsed[key] = decoded
                        continue
                except json.JSONDecodeError:
                    pass
            parsed[key] = [v for v in raw_list if v != ""]
        elif is_json:
            raw_list = query_dict.getlist(key)
            if any(hasattr(v, "read") and hasattr(v, "name") for v in raw_list):
                parsed[key] = [
                    {
                        "name": getattr(v, "name", ""),
                        "size": getattr(v, "size", 0),
                        "content_type": getattr(v, "content_type", ""),
                    }
                    for v in raw_list
                    if hasattr(v, "read") and hasattr(v, "name")
                ]
            elif len(raw_list) > 1:
                items = []
                for v in raw_list:
                    if isinstance(v, str):
                        try:
                            items.append(json.loads(v))
                            continue
                        except json.JSONDecodeError:
                            pass
                    items.append(v)
                parsed[key] = items
            else:
                parsed[key] = query_dict.get(key)
        else:
            parsed[key] = query_dict.get(key)

    return parsed


def install_populate_overrides() -> None:
    """
    Project-level overrides for django-populate-core (without touching backend/.venv):
    1. ManyToManyField validation in DynamicModelValidator requires a list and validates each ID.
    2. Multipart QueryDict extraction preserves repeated keys via getlist() for list/M2M fields.
    """
    global _PATCHED
    if _PATCHED:
        return
    _PATCHED = True

    from populate_core.pipeline.stages import IngressStage
    from populate_core.registry.model_registry import ModelRegistry
    from populate_core.validation.schemas.base import DynamicModelValidator

    orig_coerce = DynamicModelValidator._coerce_and_validate_field.__func__

    @classmethod
    def patched_coerce(cls, field: models.Field, key: str, val: Any) -> Any:
        if getattr(field, "many_to_many", False):
            return _coerce_m2m_list(field, key, val)
        return orig_coerce(cls, field, key, val)

    DynamicModelValidator._coerce_and_validate_field = patched_coerce

    orig_ingress_execute = IngressStage.execute.__func__

    @classmethod
    def patched_ingress_execute(cls, request, action: str, model_name: str, object_id: Any | None = None):
        http_req = getattr(request, "_request", request)
        ct = (getattr(http_req, "content_type", "") or "").lower()
        if "multipart/form-data" in ct:
            try:
                _ = getattr(request, "data", None)
            except Exception:
                pass
            if getattr(http_req, "_read_started", False) and not hasattr(http_req, "_body"):
                http_req._body = b""
        context = orig_ingress_execute(cls, request, action, model_name, object_id)
        raw_data = getattr(request, "data", None)
        post_qd = raw_data if isinstance(raw_data, QueryDict) and raw_data else getattr(http_req, "POST", None)
        if isinstance(post_qd, QueryDict) and post_qd and isinstance(context.body, dict):
            meta = ModelRegistry.get(context.model_name) if ModelRegistry.is_registered(context.model_name) else None
            model_cls = getattr(meta, "model_class", None)
            context.body = _extract_multipart_body(post_qd, model_cls)
        return context

    IngressStage.execute = patched_ingress_execute
