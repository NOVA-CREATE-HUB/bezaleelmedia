from django_filters import rest_framework as filters
from rest_framework import serializers

from apps.common.content_serializers import image_field
from apps.common.dashboard import (
    DashboardModelViewSet,
    ReorderMixin,
    WorkflowViewSet,
    dashboard_schema,
)
from apps.common.refs import image_or_none
from apps.media_library.serializers import ImageSerializer

from .models import Client, Testimonial


class ClientEditSerializer(serializers.ModelSerializer):
    logo = image_field()
    logo_image = serializers.SerializerMethodField()

    class Meta:
        model = Client
        fields = [
            "id",
            "name",
            "logo",
            "logo_image",
            "website",
            "sector",
            "show_logo",
            "order",
            "is_demo",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["is_demo", "created_at", "updated_at"]

    def get_logo_image(self, obj) -> ImageSerializer(allow_null=True):  # type: ignore[valid-type]
        return image_or_none(obj.logo, self.context)


class TestimonialEditSerializer(serializers.ModelSerializer):
    photo = image_field()
    photo_image = serializers.SerializerMethodField()
    from_customer = serializers.SerializerMethodField()
    updated_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Testimonial
        fields = [
            "id",
            "quote",
            "author_name",
            "author_role",
            "company",
            "client",
            "project",
            "photo",
            "photo_image",
            "is_featured",
            "order",
            "status",
            "published_at",
            "is_demo",
            "from_customer",
            "created_at",
            "updated_at",
            "updated_by_name",
        ]
        read_only_fields = ["status", "published_at", "is_demo", "created_at", "updated_at"]

    def get_photo_image(self, obj) -> ImageSerializer(allow_null=True):  # type: ignore[valid-type]
        return image_or_none(obj.photo, self.context)

    def get_from_customer(self, obj) -> bool:
        return obj.submitted_by_id is not None

    def get_updated_by_name(self, obj) -> str:
        return obj.updated_by.get_full_name() if obj.updated_by else ""


class TestimonialFilter(filters.FilterSet):
    from_customer = filters.BooleanFilter(
        field_name="submitted_by", lookup_expr="isnull", exclude=True
    )

    class Meta:
        model = Testimonial
        fields = ["status", "is_featured", "is_demo", "project", "client"]


@dashboard_schema("dashboard clients")
class ClientDashboardViewSet(ReorderMixin, DashboardModelViewSet):
    queryset = Client.objects.select_related("logo")
    serializer_class = ClientEditSerializer
    filterset_fields = ["show_logo", "is_demo"]
    search_fields = ["name", "sector"]
    ordering_fields = ["order", "name"]


@dashboard_schema("dashboard testimonials")
class TestimonialDashboardViewSet(ReorderMixin, WorkflowViewSet):
    queryset = Testimonial.objects.select_related("photo", "updated_by", "project", "client")
    serializer_class = TestimonialEditSerializer
    filterset_class = TestimonialFilter
    search_fields = ["quote", "author_name", "company"]
    ordering_fields = ["order", "updated_at"]
