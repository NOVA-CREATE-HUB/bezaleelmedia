"""SEO blocks with site-wide fallbacks applied on the server."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.media_library.serializers import ImageSerializer

from .models import SiteSettings


class SeoSerializer(serializers.Serializer):
    title = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    share_image = ImageSerializer(allow_null=True)


def _site(context):
    cache = context.setdefault("_site_settings", None) if isinstance(context, dict) else None
    if cache is None:
        cache = SiteSettings.load()
        if isinstance(context, dict):
            context["_site_settings"] = cache
    return cache


def seo_for(obj, context, title="", description="", image=None) -> dict:
    site = _site(context)
    image = getattr(obj, "share_image", None) or image or site.default_share_image
    page_title = getattr(obj, "seo_title", "") or (
        f"{title} | {site.site_name}" if title else site.default_seo_title or site.site_name
    )
    return {
        "title": page_title,
        "description": getattr(obj, "seo_description", "")
        or description
        or site.default_seo_description,
        "share_image": ImageSerializer(image, context=context).data
        if image is not None and image.renditions
        else None,
    }


@extend_schema_field(SeoSerializer)
class SeoField(serializers.Field):
    """Read-only `seo` for a page-like object. Pass the attributes used as fallbacks."""

    def __init__(self, title_attr="title", description_attr="summary", image_attr="cover", **kw):
        self.title_attr, self.description_attr, self.image_attr = (
            title_attr,
            description_attr,
            image_attr,
        )
        kw["source"] = "*"
        kw["read_only"] = True
        super().__init__(**kw)

    def to_representation(self, obj):
        return seo_for(
            obj,
            self.context,
            title=getattr(obj, self.title_attr, "") or "",
            description=getattr(obj, self.description_attr, "") or "",
            image=getattr(obj, self.image_attr, None),
        )


class SeoWriteSerializer(serializers.Serializer):
    """Dashboard `seo` object: {title, description, share_image}."""

    title = serializers.CharField(max_length=70, allow_blank=True, required=False)
    description = serializers.CharField(max_length=160, allow_blank=True, required=False)
    share_image = serializers.IntegerField(allow_null=True, required=False)


class SeoEditableMixin(serializers.Serializer):
    """Adds a writable nested `seo` object mapped onto the SEOFields columns."""

    seo = SeoWriteSerializer(required=False)

    def to_representation(self, obj):
        data = super().to_representation(obj)
        data["seo"] = {
            "title": obj.seo_title,
            "description": obj.seo_description,
            "share_image": obj.share_image_id,
        }
        return data

    def validate_seo(self, value):
        from apps.media_library.models import MediaAsset

        image = value.get("share_image")
        if image and not MediaAsset.objects.filter(pk=image, kind="image").exists():
            raise serializers.ValidationError({"share_image": "Choose an existing image."})
        return value

    @staticmethod
    def apply_seo(instance, seo):
        if "title" in seo:
            instance.seo_title = seo["title"]
        if "description" in seo:
            instance.seo_description = seo["description"]
        if "share_image" in seo:
            instance.share_image_id = seo["share_image"]
