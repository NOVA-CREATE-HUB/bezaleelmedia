from django.core.exceptions import ValidationError as DjangoValidationError
from PIL import Image as PILImage
from rest_framework import serializers

from . import uploads
from .models import ALT_REQUIRED, Collection, MediaAsset, Video
from .serializers import FocalPointSerializer, ImageSerializer, absolute


class CollectionSerializer(serializers.ModelSerializer):
    asset_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Collection
        fields = ["id", "name", "slug", "asset_count"]
        read_only_fields = ["slug"]


class UploadUrlRequestSerializer(serializers.Serializer):
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=100)
    size = serializers.IntegerField(min_value=1)
    kind = serializers.ChoiceField(choices=MediaAsset.Kind.choices)


class UploadUrlResponseSerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=["presigned", "direct"])
    upload_url = serializers.URLField(required=False)
    key = serializers.CharField(required=False)
    headers = serializers.DictField(child=serializers.CharField(), required=False)
    expires_in = serializers.IntegerField(required=False)


class MediaAssetSerializer(serializers.ModelSerializer):
    """Dashboard shape: everything an editor can see and change."""

    file = serializers.FileField(write_only=True, required=False)
    key = serializers.CharField(write_only=True, required=False)
    url = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    focal_point = FocalPointSerializer(required=False, allow_null=True)
    tags = serializers.ListField(child=serializers.CharField(max_length=40), required=False)
    uploaded_by_name = serializers.SerializerMethodField()
    collection = serializers.PrimaryKeyRelatedField(
        queryset=Collection.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = MediaAsset
        fields = [
            "id",
            "kind",
            "file",
            "key",
            "url",
            "image",
            "title",
            "alt_text",
            "is_decorative",
            "caption",
            "credit",
            "licence",
            "collection",
            "tags",
            "width",
            "height",
            "focal_point",
            "file_size",
            "mime_type",
            "is_demo",
            "uploaded_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["width", "height", "file_size", "mime_type", "is_demo"]

    def get_url(self, obj) -> str:
        return absolute(self.context.get("request"), obj.file.url) if obj.file else ""

    def get_image(self, obj) -> ImageSerializer(allow_null=True):  # type: ignore[valid-type]
        if obj.kind != MediaAsset.Kind.IMAGE or not obj.renditions:
            return None
        return ImageSerializer(obj, context=self.context).data

    def get_uploaded_by_name(self, obj) -> str:
        return obj.uploaded_by.get_full_name() if obj.uploaded_by else ""

    def to_representation(self, obj):
        data = super().to_representation(obj)
        data["tags"] = obj.tag_list
        data["focal_point"] = (
            {"x": obj.focal_x, "y": obj.focal_y} if obj.focal_x is not None else None
        )
        return data

    def validate(self, attrs):
        creating = self.instance is None
        if creating:
            kind = attrs.get("kind", MediaAsset.Kind.IMAGE)
            upload, key = attrs.get("file"), attrs.get("key")
            if bool(upload) == bool(key):
                raise serializers.ValidationError({"file": "Choose one file to upload."})
            if upload:
                ext = uploads.check(kind, upload.name, upload.content_type, upload.size)
                if kind == MediaAsset.Kind.IMAGE:
                    try:
                        PILImage.open(upload).verify()
                    except Exception as exc:  # noqa: BLE001
                        raise serializers.ValidationError(
                            {"file": "This file isn't a readable image."}
                        ) from exc
                    upload.seek(0)
                attrs["_ext"] = ext
        kind = attrs.get("kind", getattr(self.instance, "kind", MediaAsset.Kind.IMAGE))
        decorative = attrs.get("is_decorative", getattr(self.instance, "is_decorative", False))
        alt = attrs.get("alt_text", getattr(self.instance, "alt_text", ""))
        if kind == MediaAsset.Kind.IMAGE and not decorative and not (alt or "").strip():
            raise serializers.ValidationError({"alt_text": ALT_REQUIRED})
        return attrs

    def _apply(self, instance, attrs):
        if "tags" in attrs:
            instance.tags = ", ".join(dict.fromkeys(t.strip() for t in attrs.pop("tags")))
        if "focal_point" in attrs:
            fp = attrs.pop("focal_point")
            instance.focal_x, instance.focal_y = (fp["x"], fp["y"]) if fp else (None, None)
        for name, value in attrs.items():
            setattr(instance, name, value)
        return instance

    def create(self, validated_data):
        from django.core.files.storage import default_storage

        kind = validated_data.get("kind", MediaAsset.Kind.IMAGE)
        upload, key = validated_data.pop("file", None), validated_data.pop("key", None)
        ext = validated_data.pop("_ext", None)
        if upload:
            name = default_storage.save(uploads.new_key(ext), upload)
            size, mime = upload.size, upload.content_type
        else:
            if not uploads.uses_bucket() or not key.startswith("library/"):
                raise serializers.ValidationError({"key": "Upload the file first, then save it."})
            meta = uploads.head(key)
            if meta is None:
                raise serializers.ValidationError({"key": "The upload didn't finish. Try again."})
            try:
                uploads.check(kind, key, meta["content_type"], meta["size"])
            except serializers.ValidationError:
                default_storage.delete(key)
                raise
            name, size, mime = key, meta["size"], meta["content_type"]
        request = self.context.get("request")
        asset = MediaAsset(
            file=name,
            file_size=size,
            mime_type=mime,
            uploaded_by=request.user if request else None,
        )
        self._apply(asset, validated_data)
        if not asset.title:
            asset.title = (upload.name if upload else key).rsplit("/", 1)[-1].rsplit(".", 1)[0]
        asset.save()
        if asset.kind == MediaAsset.Kind.IMAGE:
            from .images import delete_files, process_image

            try:
                process_image(asset)
            except Exception as exc:  # noqa: BLE001
                delete_files(asset)
                asset.delete()
                raise serializers.ValidationError(
                    {"file": "This image couldn't be processed. Try a JPG or PNG."}
                ) from exc
        return asset

    def update(self, instance, validated_data):
        validated_data.pop("file", None)
        validated_data.pop("key", None)
        validated_data.pop("kind", None)  # kind is fixed at upload
        self._apply(instance, validated_data)
        instance.save()
        return instance


class VideoDashboardSerializer(serializers.ModelSerializer):
    poster = serializers.PrimaryKeyRelatedField(
        queryset=MediaAsset.objects.filter(kind="image"), required=False, allow_null=True
    )
    file = serializers.PrimaryKeyRelatedField(
        queryset=MediaAsset.objects.filter(kind="video"), required=False, allow_null=True
    )
    poster_image = serializers.SerializerMethodField()

    class Meta:
        model = Video
        fields = [
            "id",
            "title",
            "provider",
            "url",
            "embed_url",
            "file",
            "poster",
            "poster_image",
            "duration_seconds",
            "is_showreel",
            "showreel_order",
            "is_main_showreel",
            "is_demo",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["provider", "embed_url", "is_demo"]

    def get_poster_image(self, obj) -> ImageSerializer(allow_null=True):  # type: ignore[valid-type]
        if not obj.poster_id or not obj.poster.renditions:
            return None
        return ImageSerializer(obj.poster, context=self.context).data

    def validate(self, attrs):
        instance = self.instance or Video()
        for name, value in attrs.items():
            setattr(instance, name, value)
        try:
            instance.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict) from exc
        attrs["provider"], attrs["embed_url"] = instance.provider, instance.embed_url
        return attrs
