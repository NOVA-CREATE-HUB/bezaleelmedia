from django.contrib.contenttypes.models import ContentType

from .models import ActivityLog


def log(actor, action, obj=None, note="", label=None):
    """Record an action in the activity log. `obj` may be any model instance or None."""
    content_type = object_id = None
    if obj is not None:
        content_type = ContentType.objects.get_for_model(type(obj))
        object_id = str(obj.pk)
    return ActivityLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        action=action,
        content_type=content_type,
        object_id=object_id or "",
        object_label=(label if label is not None else (str(obj) if obj is not None else ""))[:200],
        note=note,
    )
