from apps.analytics.fields import ItemStatsField
from apps.common.blocks import BlocksField
from apps.common.content_serializers import WORKFLOW_FIELDS, ContentSerializer, image_field
from apps.common.dashboard import ReorderMixin, WorkflowViewSet, dashboard_schema

from .models import Service


class ServiceEditSerializer(ContentSerializer):
    cover = image_field()
    body = BlocksField(required=False)
    stats = ItemStatsField("service")

    class Meta:
        model = Service
        fields = [
            "id",
            "title",
            "slug",
            "summary",
            "cover",
            "cover_image",
            "body",
            "order",
            "is_featured",
            "featured_order",
            "seo",
            "stats",
            *WORKFLOW_FIELDS,
        ]
        read_only_fields = WORKFLOW_FIELDS
        extra_kwargs = {"slug": {"required": False}}


@dashboard_schema("dashboard services")
class ServiceDashboardViewSet(ReorderMixin, WorkflowViewSet):
    queryset = Service.objects.select_related("cover", "updated_by")
    serializer_class = ServiceEditSerializer
    filterset_fields = ["status", "is_featured", "is_demo"]
    search_fields = ["title", "summary"]
    ordering_fields = ["order", "title", "updated_at"]
    preview_content_type = "services.service"
