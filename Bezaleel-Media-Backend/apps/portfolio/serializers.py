from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.clients.serializers import TestimonialSerializer, testimonial_queryset
from apps.common.blocks import ExpandedBlocksField
from apps.common.refs import ClientRefSerializer, ServiceRefSerializer, image_or_none
from apps.common.seo import SeoField
from apps.media_library.serializers import ImageSerializer, VideoSerializer

from .models import Project


class CreditSerializer(serializers.Serializer):
    role = serializers.CharField()
    name = serializers.CharField()


class ProjectCardSerializer(serializers.ModelSerializer):
    client = serializers.SerializerMethodField()
    client_name = serializers.CharField(read_only=True)
    services = serializers.SerializerMethodField()
    cover = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "slug",
            "title",
            "client",
            "client_name",
            "services",
            "medium",
            "year",
            "location",
            "cover",
            "is_featured",
            "is_demo",
        ]

    @extend_schema_field(ClientRefSerializer(allow_null=True))
    def get_client(self, obj):
        if obj.client is None:
            return None
        return {"name": obj.client.name, "logo": image_or_none(obj.client.logo, self.context)}

    @extend_schema_field(ServiceRefSerializer(many=True))
    def get_services(self, obj):
        # Only live services are linked from a public card.
        return [
            {"slug": s.slug, "title": s.title}
            for s in obj.services.all()
            if s.status == "published"
        ]

    @extend_schema_field(ImageSerializer(allow_null=True))
    def get_cover(self, obj):
        return image_or_none(obj.cover, self.context)


def card_queryset():
    return (
        Project.objects.published()
        .select_related("cover", "client__logo")
        .prefetch_related("services")
    )


class ProjectDetailSerializer(ProjectCardSerializer):
    body = ExpandedBlocksField()
    gallery = serializers.SerializerMethodField()
    videos = serializers.SerializerMethodField()
    credits = CreditSerializer(many=True)
    testimonial = serializers.SerializerMethodField()
    related = serializers.SerializerMethodField()
    seo = SeoField()

    class Meta(ProjectCardSerializer.Meta):
        fields = [
            *ProjectCardSerializer.Meta.fields,
            "summary",
            "body",
            "gallery",
            "videos",
            "credits",
            "testimonial",
            "related",
            "seo",
        ]

    @extend_schema_field(ImageSerializer(many=True))
    def get_gallery(self, obj):
        out = []
        for row in obj.images.all():
            data = image_or_none(row.asset, self.context)
            if data:
                if row.caption:
                    data = {**data, "caption": row.caption}
                out.append(data)
        return out

    @extend_schema_field(VideoSerializer(many=True))
    def get_videos(self, obj):
        return [VideoSerializer(row.video, context=self.context).data for row in obj.videos.all()]

    @extend_schema_field(TestimonialSerializer(allow_null=True))
    def get_testimonial(self, obj):
        item = testimonial_queryset().filter(project=obj).first()
        return TestimonialSerializer(item, context=self.context).data if item else None

    @extend_schema_field(ProjectCardSerializer(many=True))
    def get_related(self, obj):
        service_ids = [s.pk for s in obj.services.all()]
        related = (
            card_queryset()
            .filter(services__in=service_ids)
            .exclude(pk=obj.pk)
            .distinct()
            .order_by("-published_at")[:3]
        )
        return ProjectCardSerializer(related, many=True, context=self.context).data


def detail_queryset(base=None):
    from apps.portfolio.models import Project as P

    qs = base if base is not None else P.objects.all()
    return qs.select_related("cover", "client__logo", "share_image").prefetch_related(
        "services", "images__asset", "videos__video__poster", "videos__video__file"
    )
