"""Where is an asset or video used? Scans foreign keys and block bodies."""

from django.apps import apps


def _label(obj) -> str:
    for attr in ("title", "name", "label", "site_name", "hero_heading", "author_name"):
        value = getattr(obj, attr, "")
        if value:
            return str(value)
    return str(obj)


def _block_refs(body, asset_ids=(), video_ids=()):
    for block in body or []:
        if not isinstance(block, dict):
            continue
        value = block.get("value") or {}
        kind = block.get("type")
        if not isinstance(value, dict):
            continue
        if kind == "image" and value.get("image") in asset_ids:
            yield "body"
        elif kind == "gallery" and set(value.get("images") or []) & set(asset_ids):
            yield "body"
        elif kind == "video" and value.get("video") in video_ids:
            yield "body"


def find_usages(target) -> list[dict]:
    """[{type, id, title, field}] for every row pointing at `target` (MediaAsset or Video)."""
    usages = []
    model = type(target)
    for field in model._meta.get_fields(include_hidden=True):
        if not (field.is_relation and field.auto_created and not field.concrete):
            continue
        if field.one_to_many or field.one_to_one:
            related = field.related_model
            fk = field.field
            for obj in related.objects.filter(**{fk.name: target}):
                owner = getattr(obj, "project", None) or obj  # gallery rows point at a project
                usages.append(
                    {
                        "type": owner._meta.label_lower,
                        "id": owner.pk,
                        "title": _label(owner),
                        "field": fk.name if owner is obj else related._meta.model_name,
                    }
                )
    is_video = model._meta.label_lower == "media_library.video"
    for body_model in apps.get_models():
        if not any(f.name == "body" for f in body_model._meta.get_fields()):
            continue
        for obj in body_model.objects.exclude(body=[]).only("pk", "body"):
            refs = list(
                _block_refs(
                    obj.body,
                    asset_ids=() if is_video else (target.pk,),
                    video_ids=(target.pk,) if is_video else (),
                )
            )
            if refs:
                full = body_model.objects.get(pk=obj.pk)
                usages.append(
                    {
                        "type": body_model._meta.label_lower,
                        "id": obj.pk,
                        "title": _label(full),
                        "field": "body",
                    }
                )
    return usages
