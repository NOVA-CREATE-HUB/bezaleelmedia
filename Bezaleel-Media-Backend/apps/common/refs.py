"""Small reference shapes shared across apps (kept here to avoid import cycles)."""

from rest_framework import serializers

from apps.media_library.serializers import ImageSerializer


class ServiceRefSerializer(serializers.Serializer):
    slug = serializers.CharField()
    title = serializers.CharField()


class ClientRefSerializer(serializers.Serializer):
    name = serializers.CharField()
    logo = ImageSerializer(allow_null=True)


def image_or_none(asset, context):
    if asset is None or not asset.renditions:
        return None
    return ImageSerializer(asset, context=context).data
