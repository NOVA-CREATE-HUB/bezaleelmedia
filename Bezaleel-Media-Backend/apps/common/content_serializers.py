"""Shared base for dashboard (editable) content serializers."""

from rest_framework import serializers

from apps.media_library.models import MediaAsset
from apps.media_library.serializers import ImageSerializer

from .seo import SeoEditableMixin

WORKFLOW_FIELDS = [
    "status",
    "published_at",
    "is_demo",
    "created_at",
    "updated_at",
    "updated_by_name",
]


def image_field(**kwargs):
    kwargs.setdefault("required", False)
    kwargs.setdefault("allow_null", True)
    return serializers.PrimaryKeyRelatedField(
        queryset=MediaAsset.objects.filter(kind="image"), **kwargs
    )


class ContentSerializer(SeoEditableMixin, serializers.ModelSerializer):
    """Editable shape: relation IDs, raw blocks, nested seo, workflow metadata read-only."""

    updated_by_name = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()

    def get_updated_by_name(self, obj) -> str:
        return obj.updated_by.get_full_name() if getattr(obj, "updated_by", None) else ""

    def get_cover_image(self, obj) -> ImageSerializer(allow_null=True):  # type: ignore[valid-type]
        cover = getattr(obj, "cover", None)
        if cover is None or not cover.renditions:
            return None
        return ImageSerializer(cover, context=self.context).data

    def create(self, validated_data):
        seo = validated_data.pop("seo", None)
        instance = super().create(validated_data)
        if seo:
            self.apply_seo(instance, seo)
            instance.save()
        return instance

    def update(self, instance, validated_data):
        seo = validated_data.pop("seo", None)
        if seo:
            self.apply_seo(instance, seo)
        return super().update(instance, validated_data)
