from django.db import transaction
from rest_framework import serializers

from apps.analytics.fields import ItemStatsField
from apps.common.blocks import BlocksField
from apps.common.content_serializers import WORKFLOW_FIELDS, ContentSerializer, image_field
from apps.common.dashboard import WorkflowViewSet, dashboard_schema
from apps.media_library.models import MediaAsset, Video

from .models import Project, ProjectImage, ProjectVideo


class GalleryItemSerializer(serializers.Serializer):
    asset = serializers.PrimaryKeyRelatedField(queryset=MediaAsset.objects.filter(kind="image"))
    caption = serializers.CharField(max_length=300, allow_blank=True, required=False, default="")


class CreditWriteSerializer(serializers.Serializer):
    role = serializers.CharField(max_length=80)
    name = serializers.CharField(max_length=120)


class ProjectEditSerializer(ContentSerializer):
    cover = image_field()
    body = BlocksField(required=False)
    credits = CreditWriteSerializer(many=True, required=False)
    gallery = GalleryItemSerializer(many=True, required=False)
    videos = serializers.PrimaryKeyRelatedField(
        queryset=Video.objects.all(), many=True, required=False
    )
    stats = ItemStatsField("project")

    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "slug",
            "client",
            "client_name_override",
            "services",
            "medium",
            "year",
            "location",
            "summary",
            "cover",
            "cover_image",
            "body",
            "credits",
            "gallery",
            "videos",
            "is_featured",
            "featured_order",
            "seo",
            "stats",
            *WORKFLOW_FIELDS,
        ]
        read_only_fields = WORKFLOW_FIELDS
        extra_kwargs = {"slug": {"required": False}, "services": {"required": False}}

    def to_representation(self, obj):
        data = super().to_representation(obj)
        data["gallery"] = [{"asset": r.asset_id, "caption": r.caption} for r in obj.images.all()]
        data["videos"] = [r.video_id for r in obj.videos.all()]
        return data

    def _save_children(self, project, gallery, videos):
        if gallery is not None:
            project.images.all().delete()
            ProjectImage.objects.bulk_create(
                ProjectImage(project=project, asset=g["asset"], caption=g["caption"], order=i)
                for i, g in enumerate(gallery)
            )
        if videos is not None:
            project.videos.all().delete()
            ProjectVideo.objects.bulk_create(
                ProjectVideo(project=project, video=v, order=i) for i, v in enumerate(videos)
            )

    @transaction.atomic
    def create(self, validated_data):
        gallery = validated_data.pop("gallery", None)
        videos = validated_data.pop("videos", None)
        project = super().create(validated_data)
        self._save_children(project, gallery, videos)
        return project

    @transaction.atomic
    def update(self, instance, validated_data):
        gallery = validated_data.pop("gallery", None)
        videos = validated_data.pop("videos", None)
        project = super().update(instance, validated_data)
        self._save_children(project, gallery, videos)
        return project


@dashboard_schema("dashboard projects")
class ProjectDashboardViewSet(WorkflowViewSet):
    queryset = Project.objects.select_related("cover", "updated_by", "client").prefetch_related(
        "services", "images", "videos"
    )
    serializer_class = ProjectEditSerializer
    filterset_fields = ["status", "is_featured", "is_demo", "medium", "services", "client"]
    search_fields = ["title", "summary", "location"]
    ordering_fields = ["updated_at", "published_at", "title", "featured_order"]
    preview_content_type = "portfolio.project"
