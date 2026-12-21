from django_filters import rest_framework as filters
from drf_spectacular.utils import extend_schema, extend_schema_view

from apps.common.public import PublicReadOnlyViewSet

from .models import Post
from .serializers import PostCardSerializer, PostDetailSerializer


class PostFilter(filters.FilterSet):
    category = filters.ChoiceFilter(choices=Post.Category.choices)
    tag = filters.CharFilter(field_name="tags", lookup_expr="icontains")
    service = filters.CharFilter(field_name="services__slug")

    class Meta:
        model = Post
        fields = ["category", "tag", "service"]


@extend_schema_view(list=extend_schema(tags=["public"]), retrieve=extend_schema(tags=["public"]))
class PostViewSet(PublicReadOnlyViewSet):
    """The journal: published posts, newest first."""

    # No .published() here: the base class adds it per request, with the current time.
    queryset = (
        Post.objects.select_related("cover", "author")
        .prefetch_related("services")
        .order_by("-published_at")
    )
    filterset_class = PostFilter
    search_fields = ["title", "excerpt", "tags"]

    def get_serializer_class(self):
        return PostDetailSerializer if self.action == "retrieve" else PostCardSerializer
