from rest_framework import serializers

from apps.common.blocks import BlocksField
from apps.common.content_serializers import WORKFLOW_FIELDS, ContentSerializer
from apps.common.dashboard import WorkflowViewSet, dashboard_schema

from .models import RESERVED_PATHS, Page, normalise_path


class PageEditSerializer(ContentSerializer):
    body = BlocksField(required=False)

    class Meta:
        model = Page
        fields = ["id", "title", "path", "intro", "body", "show_in_menus", "seo", *WORKFLOW_FIELDS]
        read_only_fields = WORKFLOW_FIELDS

    def validate_path(self, value):
        path = normalise_path(value)
        if path in RESERVED_PATHS or path.startswith(("/dashboard/", "/account/")):
            raise serializers.ValidationError(
                "This address is used by the website. Choose another."
            )
        clash = Page.objects.filter(path=path)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("Another page already uses this address.")
        return path


@dashboard_schema("dashboard pages")
class PageDashboardViewSet(WorkflowViewSet):
    queryset = Page.objects.select_related("updated_by")
    serializer_class = PageEditSerializer
    filterset_fields = ["status", "is_demo", "show_in_menus"]
    search_fields = ["title", "path", "intro"]
    ordering_fields = ["path", "title", "updated_at"]
    preview_content_type = "pages.page"
