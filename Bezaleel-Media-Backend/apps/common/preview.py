"""Signed, expiring preview links for unpublished content."""

from datetime import timedelta

from django.conf import settings
from django.core import signing
from django.utils import timezone
from django.utils.module_loading import import_string
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from .public import PublicAPIView

SALT = "bezaleel.preview"
MAX_AGE = 3600
EXPIRED = "This preview link has expired. Open a new preview from the dashboard."

# content_type -> (model path, public detail serializer path)
REGISTRY = {
    "services.service": (
        "apps.services.models.Service",
        "apps.services.serializers.ServiceDetailSerializer",
    ),
    "portfolio.project": (
        "apps.portfolio.models.Project",
        "apps.portfolio.serializers.ProjectDetailSerializer",
    ),
    "pages.page": ("apps.pages.models.Page", "apps.pages.serializers.PageSerializer"),
    "blog.post": ("apps.blog.models.Post", "apps.blog.serializers.PostDetailSerializer"),
    "common.homepage": (
        "apps.common.models.HomePage",
        "apps.common.site_serializers.HomeSerializer",
    ),
}


def make_link(content_type: str, pk: int) -> dict:
    token = signing.dumps({"ct": content_type, "id": pk}, salt=SALT)
    base = settings.FRONTEND_URL.rstrip("/")
    return {
        "url": f"{base}/preview?content_type={content_type}&token={token}",
        "token": token,
        "expires_at": timezone.now() + timedelta(seconds=MAX_AGE),
    }


class PreviewLinkSerializer(serializers.Serializer):
    url = serializers.URLField()
    token = serializers.CharField()
    expires_at = serializers.DateTimeField()


class PreviewView(PublicAPIView):
    """Any content (draft included) in its public detail shape, with a valid preview token."""

    @extend_schema(
        tags=["public"],
        parameters=[
            OpenApiParameter("content_type", str, required=True, enum=list(REGISTRY)),
            OpenApiParameter("token", str, required=True),
        ],
        responses=OpenApiTypes.OBJECT,
    )
    def get(self, request):
        content_type = request.query_params.get("content_type", "")
        if content_type not in REGISTRY:
            raise ValidationError({"content_type": ["This content can't be previewed."]})
        try:
            payload = signing.loads(
                request.query_params.get("token", ""), salt=SALT, max_age=MAX_AGE
            )
        except signing.BadSignature as exc:
            raise PermissionDenied(EXPIRED) from exc
        if payload.get("ct") != content_type:
            raise PermissionDenied(EXPIRED)
        model_path, serializer_path = REGISTRY[content_type]
        model = import_string(model_path)
        obj = model.objects.filter(pk=payload.get("id")).first()
        if obj is None:
            raise PermissionDenied("This item no longer exists.")
        serializer = import_string(serializer_path)(obj, context={"request": request})
        status_value = getattr(obj, "status", "draft")
        return Response(
            {**serializer.data, "preview": {"status": status_value, "content_type": content_type}}
        )
