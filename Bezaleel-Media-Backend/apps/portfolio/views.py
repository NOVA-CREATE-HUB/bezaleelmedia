from django_filters import rest_framework as filters
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework.exceptions import ValidationError

from apps.common.pagination import StandardPagination
from apps.common.public import PublicAPIView, PublicReadOnlyViewSet
from apps.media_library.models import Video
from apps.media_library.serializers import VideoSerializer

from .models import Project
from .serializers import ProjectCardSerializer, ProjectDetailSerializer, detail_queryset


class ProjectFilter(filters.FilterSet):
    service = filters.CharFilter(method="filter_service", help_text="Service slug")
    medium = filters.CharFilter(method="filter_medium", help_text="photo, video or mixed")
    featured = filters.BooleanFilter(field_name="is_featured")

    class Meta:
        model = Project
        fields = []

    def filter_service(self, queryset, name, value):
        return queryset.filter(services__slug=value, services__status="published").distinct()

    def filter_medium(self, queryset, name, value):
        if value not in Project.Medium.values:
            raise ValidationError({"medium": ["Choose photo, video or mixed."]})
        return queryset.filter(medium=value)


@extend_schema_view(list=extend_schema(tags=["public"]), retrieve=extend_schema(tags=["public"]))
class ProjectViewSet(PublicReadOnlyViewSet):
    """Published case studies, newest first."""

    queryset = Project.objects.all()
    filterset_class = ProjectFilter
    pagination_class = StandardPagination
    search_fields = []
    ordering_fields = []

    def get_queryset(self):
        qs = detail_queryset(super().get_queryset()) if self.action == "retrieve" else None
        if qs is None:
            qs = (
                super()
                .get_queryset()
                .select_related("cover", "client__logo")
                .prefetch_related("services")
            )
        return qs.order_by("-published_at", "-id")

    def get_serializer_class(self):
        return ProjectDetailSerializer if self.action == "retrieve" else ProjectCardSerializer


@extend_schema(tags=["public"], responses=VideoSerializer(many=True))
class ShowreelView(PublicAPIView):
    """Showreel videos: the main reel first, then in the chosen order."""

    def get(self, request):
        from rest_framework.response import Response

        videos = (
            Video.objects.filter(is_showreel=True)
            .select_related("poster", "file")
            .order_by("-is_main_showreel", "showreel_order", "-created_at")
        )
        return Response(VideoSerializer(videos, many=True, context={"request": request}).data)
