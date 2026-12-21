from drf_spectacular.utils import extend_schema, extend_schema_view

from apps.common.public import PublicReadOnlyViewSet

from .models import Service
from .serializers import ServiceCardSerializer, ServiceDetailSerializer


@extend_schema_view(list=extend_schema(tags=["public"]), retrieve=extend_schema(tags=["public"]))
class ServiceViewSet(PublicReadOnlyViewSet):
    """Published services in their display order (not paginated)."""

    queryset = Service.objects.select_related("cover", "share_image").order_by("order", "title")
    pagination_class = None
    filter_backends = []

    def get_serializer_class(self):
        return ServiceDetailSerializer if self.action == "retrieve" else ServiceCardSerializer
