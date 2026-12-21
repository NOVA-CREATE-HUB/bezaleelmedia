from rest_framework import serializers

from apps.analytics.fields import ItemStatsField
from apps.common.blocks import BlocksField
from apps.common.content_serializers import WORKFLOW_FIELDS, ContentSerializer, image_field
from apps.common.dashboard import WorkflowViewSet, dashboard_schema
from apps.services.models import Service

from .models import Post


class PostEditSerializer(ContentSerializer):
    cover = image_field()
    body = BlocksField(required=False)
    services = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Service.objects.all(), required=False
    )
    byline = serializers.CharField(read_only=True)
    stats = ItemStatsField("post")

    class Meta:
        model = Post
        fields = [
            "id", "title", "slug", "excerpt", "cover", "cover_image", "body", "category",
            "tags", "author", "author_name", "byline", "services", "is_featured",
            "reading_minutes", "seo", "stats", *WORKFLOW_FIELDS,
        ]  # fmt: skip
        read_only_fields = [*WORKFLOW_FIELDS, "reading_minutes", "author"]
        extra_kwargs = {"slug": {"required": False}}

    def create(self, validated_data):
        validated_data.setdefault("author", self.context["request"].user)
        return super().create(validated_data)


@dashboard_schema("dashboard journal")
class PostDashboardViewSet(WorkflowViewSet):
    queryset = Post.objects.select_related("cover", "author", "updated_by").prefetch_related(
        "services"
    )
    serializer_class = PostEditSerializer
    filterset_fields = ["status", "category", "is_featured", "is_demo"]
    search_fields = ["title", "excerpt", "tags"]
    ordering_fields = ["published_at", "updated_at", "title"]
    preview_content_type = "blog.post"
