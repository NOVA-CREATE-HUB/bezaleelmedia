"""Turn database and model errors into clear 400/409 responses instead of 500s."""

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.db.models import ProtectedError, RestrictedError
from rest_framework import status
from rest_framework.exceptions import Throttled
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


def handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        detail = (
            exc.message_dict if hasattr(exc, "error_dict") else {"non_field_errors": exc.messages}
        )
        return Response(detail, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, (ProtectedError, RestrictedError)):
        return Response(
            {"detail": "This item is still in use elsewhere, so it can't be deleted."},
            status=status.HTTP_409_CONFLICT,
        )
    if isinstance(exc, IntegrityError):
        return Response(
            {"non_field_errors": ["This conflicts with an existing item. Check unique fields."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if isinstance(exc, Throttled):
        response = drf_handler(exc, context)
        if response is not None:
            detail = str(exc.detail).split(" Expected available")[0]
            if detail.startswith("Request was throttled"):
                detail = "Too many requests. Please try again in a few minutes."
            response.data = {"detail": detail}
        return response
    return drf_handler(exc, context)
