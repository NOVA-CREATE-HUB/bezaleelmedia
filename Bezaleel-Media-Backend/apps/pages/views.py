from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from apps.common.public import PublicAPIView

from .models import Page, normalise_path
from .serializers import PageSerializer


class PageView(PublicAPIView):
    """A published CMS page by its path, e.g. ?path=/about/."""

    @extend_schema(
        tags=["public"],
        parameters=[OpenApiParameter("path", str, required=True)],
        responses=PageSerializer,
    )
    def get(self, request):
        raw = request.query_params.get("path")
        if not raw:
            raise ValidationError({"path": ["Give the page path, for example /about/."]})
        page = Page.objects.published().filter(path=normalise_path(raw)).first()
        if page is None:
            raise NotFound("Page not found.")
        return Response(PageSerializer(page, context={"request": request}).data)
