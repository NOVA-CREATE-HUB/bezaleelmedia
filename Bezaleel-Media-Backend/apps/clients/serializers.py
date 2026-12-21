from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common.refs import image_or_none
from apps.media_library.serializers import ImageSerializer

from .models import Client, Testimonial


class ClientSerializer(serializers.ModelSerializer):
    logo = serializers.SerializerMethodField()

    class Meta:
        model = Client
        fields = ["name", "logo", "sector", "website", "is_demo"]

    @extend_schema_field(ImageSerializer(allow_null=True))
    def get_logo(self, obj):
        return image_or_none(obj.logo, self.context)


class TestimonialSerializer(serializers.ModelSerializer):
    photo = serializers.SerializerMethodField()
    project_slug = serializers.SerializerMethodField()

    class Meta:
        model = Testimonial
        fields = [
            "quote",
            "author_name",
            "author_role",
            "company",
            "photo",
            "project_slug",
            "is_demo",
        ]

    @extend_schema_field(ImageSerializer(allow_null=True))
    def get_photo(self, obj):
        return image_or_none(obj.photo, self.context)

    def get_project_slug(self, obj) -> str | None:
        project = obj.project
        if project is None or project.status != "published":
            return None
        return project.slug


def testimonial_queryset():
    return Testimonial.objects.published().select_related("photo", "project")
