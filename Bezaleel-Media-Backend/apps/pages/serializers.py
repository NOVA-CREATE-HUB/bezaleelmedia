from rest_framework import serializers

from apps.common.blocks import ExpandedBlocksField
from apps.common.seo import SeoField

from .models import Page


class PageSerializer(serializers.ModelSerializer):
    body = ExpandedBlocksField()
    seo = SeoField(description_attr="intro", image_attr="share_image")

    class Meta:
        model = Page
        fields = ["title", "path", "intro", "body", "seo"]
