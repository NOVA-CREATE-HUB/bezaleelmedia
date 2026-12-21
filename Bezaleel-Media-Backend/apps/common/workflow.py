"""Publishing workflow. The only place content status changes."""

from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from . import roles
from .activity import log
from .models import Publishable

S = Publishable.Status


def _require(user, perm):
    if not user.has_perm(perm):
        raise PermissionDenied("Your role doesn't allow this action.")


def _save(obj, user, action, note=""):
    obj.updated_by = user
    obj.save()
    log(user, action, obj, note=note)
    return obj


def submit(obj, user):
    if obj.status != S.DRAFT:
        raise ValidationError({"non_field_errors": ["Only drafts can be submitted for review."]})
    obj.status = S.IN_REVIEW
    return _save(obj, user, "submitted")


def publish(obj, user):
    _require(user, roles.PUBLISH)
    if obj.status not in (S.DRAFT, S.IN_REVIEW):
        raise ValidationError(
            {"non_field_errors": ["Only drafts or items in review can be published."]}
        )
    errors = obj.go_live_errors()
    if errors:
        raise ValidationError({"non_field_errors": errors})
    obj.status = S.PUBLISHED
    if not obj.published_at or obj.published_at > timezone.now():
        obj.published_at = timezone.now()
    return _save(obj, user, "published")


def unpublish(obj, user):
    _require(user, roles.PUBLISH)
    if obj.status != S.PUBLISHED:
        raise ValidationError({"non_field_errors": ["Only published items can be unpublished."]})
    obj.status = S.DRAFT
    return _save(obj, user, "unpublished")


def reject(obj, user, note=""):
    _require(user, roles.PUBLISH)
    if obj.status != S.IN_REVIEW:
        raise ValidationError({"non_field_errors": ["Only items in review can be sent back."]})
    obj.status = S.DRAFT
    return _save(obj, user, "rejected", note=note.strip())
