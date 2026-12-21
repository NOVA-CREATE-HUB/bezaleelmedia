"""Base classes for the public (visitor-facing) API."""

from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView


class NoCacheMixin:
    """Public responses are always revalidated, so a publish shows on the next load."""

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-cache"
        return response


class PublicAPIView(NoCacheMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []


class PublicReadOnlyViewSet(NoCacheMixin, viewsets.ReadOnlyModelViewSet):
    permission_classes = [AllowAny]
    authentication_classes = []
    lookup_field = "slug"

    def get_queryset(self):
        return super().get_queryset().published()
