"""Public Image and Video shapes, shared by every endpoint that returns media."""

from rest_framework import serializers

from .models import MediaAsset, Video


def absolute(request, url: str) -> str:
    if request is not None and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url


class FocalPointSerializer(serializers.Serializer):
    x = serializers.FloatField(min_value=0, max_value=1)
    y = serializers.FloatField(min_value=0, max_value=1)


class RenditionSerializer(serializers.Serializer):
    width = serializers.IntegerField()
    url = serializers.CharField()


class ImageSerializer(serializers.ModelSerializer):
    alt = serializers.SerializerMethodField()
    focal_point = serializers.SerializerMethodField()
    renditions = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = [
            "id",
            "alt",
            "width",
            "height",
            "focal_point",
            "renditions",
            "placeholder",
            "caption",
            "credit",
        ]

    def get_alt(self, obj) -> str:
        return "" if obj.is_decorative else obj.alt_text

    def get_focal_point(self, obj) -> FocalPointSerializer(allow_null=True):  # type: ignore[valid-type]
        if obj.focal_x is None or obj.focal_y is None:
            return None
        return {"x": obj.focal_x, "y": obj.focal_y}

    def get_renditions(self, obj) -> RenditionSerializer(many=True):  # type: ignore[valid-type]
        storage = obj.file.storage
        request = self.context.get("request")
        items = sorted((obj.renditions or {}).items(), key=lambda kv: int(kv[0]))
        return [{"width": int(w), "url": absolute(request, storage.url(key))} for w, key in items]


class VideoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    embed_url = serializers.SerializerMethodField()
    poster = ImageSerializer(allow_null=True)

    class Meta:
        model = Video
        fields = ["id", "title", "provider", "url", "embed_url", "poster", "duration_seconds"]

    def _file_url(self, obj) -> str:
        if obj.file_id and obj.file and obj.file.file:
            return absolute(self.context.get("request"), obj.file.file.url)
        return ""

    # A "file" video is either uploaded to the library or a direct link to a hosted file
    # (e.g. the demo showreel on Wikimedia Commons); an upload wins when both exist.
    def get_url(self, obj) -> str:
        return (self._file_url(obj) or obj.url) if obj.provider == Video.Provider.FILE else obj.url

    def get_embed_url(self, obj) -> str:
        if obj.provider == Video.Provider.FILE:
            return self._file_url(obj) or obj.embed_url or obj.url
        return obj.embed_url
