from django.db.models import Count, Q
from django_filters import rest_framework as filters
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.activity import log
from apps.common.dashboard import DashboardModelViewSet, ReorderMixin, dashboard_schema
from apps.common.permissions import IsStaffMember

from . import uploads
from .dashboard_serializers import (
    CollectionSerializer,
    MediaAssetSerializer,
    UploadUrlRequestSerializer,
    UploadUrlResponseSerializer,
    VideoDashboardSerializer,
)
from .images import delete_files
from .models import Collection, MediaAsset, Video
from .usages import find_usages


class UsageSerializer(serializers.Serializer):
    type = serializers.CharField()
    id = serializers.IntegerField()
    title = serializers.CharField()
    field = serializers.CharField()


class MediaFilter(filters.FilterSet):
    tag = filters.CharFilter(field_name="tags", lookup_expr="icontains")
    missing_alt = filters.BooleanFilter(method="filter_missing_alt")

    class Meta:
        model = MediaAsset
        fields = ["kind", "collection", "is_demo"]

    def filter_missing_alt(self, queryset, name, value):
        missing = Q(kind="image", is_decorative=False, alt_text="")
        return queryset.filter(missing) if value else queryset.exclude(missing)


class CanUpload(BasePermission):
    message = "Your role doesn't allow uploading media."

    def has_permission(self, request, view):
        return request.user.has_perm("media_library.add_mediaasset")


@dashboard_schema("dashboard media")
class MediaAssetViewSet(DashboardModelViewSet):
    queryset = MediaAsset.objects.select_related("uploaded_by", "collection")
    serializer_class = MediaAssetSerializer
    filterset_class = MediaFilter
    search_fields = ["title", "alt_text", "caption", "tags", "credit"]
    ordering_fields = ["created_at", "title", "file_size"]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def perform_create(self, serializer):
        asset = serializer.save()
        log(self.request.user, "uploaded", asset)

    def destroy(self, request, *args, **kwargs):
        asset = self.get_object()
        usages = find_usages(asset)
        if usages:
            places = "place" if len(usages) == 1 else "places"
            return Response(
                {"detail": f"This file is used in {len(usages)} {places}.", "usages": usages},
                status=status.HTTP_409_CONFLICT,
            )
        label = str(asset)
        delete_files(asset)
        asset.delete()
        log(request.user, "deleted", None, label=label)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(tags=["dashboard media"], responses=UsageSerializer(many=True))
    @action(detail=True, methods=["get"])
    def usages(self, request, pk=None):
        return Response(find_usages(self.get_object()))


@extend_schema(
    tags=["dashboard media"],
    request=UploadUrlRequestSerializer,
    responses=UploadUrlResponseSerializer,
)
class UploadUrlView(APIView):
    """Step 1 of an upload: validate, then sign a direct-to-bucket PUT (or ask for multipart)."""

    permission_classes = [IsStaffMember, CanUpload]

    def post(self, request):
        serializer = UploadUrlRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        ext = uploads.check(data["kind"], data["filename"], data["content_type"], data["size"])
        if not uploads.uses_bucket():
            return Response({"method": "direct"})
        key = uploads.new_key(ext)
        return Response(
            {
                "method": "presigned",
                "upload_url": uploads.presign(key, data["content_type"]),
                "key": key,
                "headers": {"Content-Type": data["content_type"]},
                "expires_in": 600,
            }
        )


@dashboard_schema("dashboard media")
class CollectionViewSet(DashboardModelViewSet):
    queryset = Collection.objects.annotate(asset_count=Count("assets"))
    serializer_class = CollectionSerializer
    pagination_class = None
    search_fields = ["name"]


@dashboard_schema("dashboard videos")
class VideoViewSet(ReorderMixin, DashboardModelViewSet):
    queryset = Video.objects.select_related("poster", "file")
    serializer_class = VideoDashboardSerializer
    filterset_fields = ["provider", "is_showreel", "is_demo"]
    search_fields = ["title"]
    ordering_fields = ["showreel_order", "created_at", "title"]
    order_field = "showreel_order"

    def destroy(self, request, *args, **kwargs):
        video = self.get_object()
        usages = find_usages(video)
        if usages:
            return Response(
                {"detail": f"This video is used in {len(usages)} places.", "usages": usages},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)
