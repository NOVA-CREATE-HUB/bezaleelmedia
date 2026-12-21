from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.clients.serializers import TestimonialSerializer, testimonial_queryset
from apps.common.blocks import ExpandedBlocksField
from apps.common.refs import image_or_none
from apps.common.seo import SeoField
from apps.media_library.serializers import ImageSerializer
from apps.portfolio.serializers import ProjectCardSerializer, card_queryset

from .models import Service


class ServiceCardSerializer(serializers.ModelSerializer):
    cover = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = ["slug", "title", "summary", "cover"]

    @extend_schema_field(ImageSerializer(allow_null=True))
    def get_cover(self, obj):
        return image_or_none(obj.cover, self.context)


class ServiceDetailSerializer(ServiceCardSerializer):
    body = ExpandedBlocksField()
    projects = serializers.SerializerMethodField()
    testimonials = serializers.SerializerMethodField()
    seo = SeoField()

    class Meta(ServiceCardSerializer.Meta):
        fields = [*ServiceCardSerializer.Meta.fields, "body", "projects", "testimonials", "seo"]

    @extend_schema_field(ProjectCardSerializer(many=True))
    def get_projects(self, obj):
        projects = card_queryset().filter(services=obj).order_by("-published_at")[:6]
        return ProjectCardSerializer(projects, many=True, context=self.context).data

    @extend_schema_field(TestimonialSerializer(many=True))
    def get_testimonials(self, obj):
        items = testimonial_queryset().filter(project__services=obj).distinct()[:3]
        return TestimonialSerializer(items, many=True, context=self.context).data
