from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common.blocks import ExpandedBlocksField
from apps.common.refs import ServiceRefSerializer, image_or_none
from apps.common.seo import SeoField
from apps.media_library.serializers import ImageSerializer

from .models import Post


def post_card_queryset():
    return Post.objects.published().select_related("cover", "author")


class PostCardSerializer(serializers.ModelSerializer):
    cover = serializers.SerializerMethodField()
    category_label = serializers.CharField(source="get_category_display")
    author = serializers.CharField(source="byline")
    tags = serializers.ListField(source="tag_list", child=serializers.CharField())

    class Meta:
        model = Post
        fields = [
            "slug", "title", "excerpt", "cover", "category", "category_label", "tags",
            "author", "reading_minutes", "published_at", "is_demo",
        ]  # fmt: skip

    @extend_schema_field(ImageSerializer(allow_null=True))
    def get_cover(self, obj):
        return image_or_none(obj.cover, self.context)


class PostDetailSerializer(PostCardSerializer):
    body = ExpandedBlocksField()
    services = ServiceRefSerializer(many=True)
    related = serializers.SerializerMethodField()
    seo = SeoField(description_attr="excerpt", image_attr="cover")

    class Meta(PostCardSerializer.Meta):
        fields = [*PostCardSerializer.Meta.fields, "body", "services", "related", "seo"]

    @extend_schema_field(PostCardSerializer(many=True))
    def get_related(self, obj):
        qs = post_card_queryset().exclude(pk=obj.pk)
        same = qs.filter(category=obj.category).order_by("-published_at")[:3]
        return PostCardSerializer(same, many=True, context=self.context).data
