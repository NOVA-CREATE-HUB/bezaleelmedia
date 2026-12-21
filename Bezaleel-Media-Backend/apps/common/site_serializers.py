"""Public /site/ and /home/ shapes."""

from django.apps import apps
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.clients.models import Client
from apps.clients.serializers import ClientSerializer, TestimonialSerializer, testimonial_queryset
from apps.media_library.serializers import ImageSerializer, VideoSerializer
from apps.pages.models import href_for
from apps.portfolio.serializers import ProjectCardSerializer, card_queryset
from apps.services.models import Service
from apps.services.serializers import ServiceCardSerializer

from .models import HomePage, Menu, SiteSettings
from .refs import image_or_none
from .seo import SeoSerializer, seo_for


class MenuItemSerializer(serializers.Serializer):
    label = serializers.CharField()
    href = serializers.CharField()
    open_in_new_tab = serializers.BooleanField()
    children = serializers.ListField(child=serializers.DictField())


def item_href(item) -> str:
    if item.page_id:
        return item.page.href
    url = item.url.strip()
    return href_for(url) if url.startswith("/") else url


def menu_tree(location) -> list[dict]:
    """Menu items whose page (if any) is published, nested one level."""
    menu = Menu.objects.filter(location=location).first()
    if menu is None:
        return []
    items = list(menu.items.select_related("page").order_by("order", "id"))

    def visible(item):
        return not item.page_id or item.page.status == "published"

    def node(item):
        return {
            "label": item.label,
            "href": item_href(item),
            "open_in_new_tab": item.open_in_new_tab,
            "children": [node(c) for c in items if c.parent_id == item.pk and visible(c)],
        }

    return [node(i) for i in items if i.parent_id is None and visible(i)]


class MenusSerializer(serializers.Serializer):
    main = MenuItemSerializer(many=True)
    footer = MenuItemSerializer(many=True)


class ContactSerializer(serializers.Serializer):
    email = serializers.CharField(allow_blank=True)
    phone = serializers.CharField(allow_blank=True)
    whatsapp = serializers.CharField(allow_blank=True)
    address = serializers.CharField(allow_blank=True)
    map_url = serializers.CharField(allow_blank=True)


class SocialSerializer(serializers.Serializer):
    instagram = serializers.CharField(allow_blank=True)
    youtube = serializers.CharField(allow_blank=True)
    facebook = serializers.CharField(allow_blank=True)
    x = serializers.CharField(allow_blank=True)
    tiktok = serializers.CharField(allow_blank=True)
    linkedin = serializers.CharField(allow_blank=True)
    vimeo = serializers.CharField(allow_blank=True)


class SiteSerializer(serializers.Serializer):
    site_name = serializers.CharField()
    tagline = serializers.CharField(allow_blank=True)
    logo = ImageSerializer(allow_null=True)
    logo_dark = ImageSerializer(allow_null=True)
    favicon = ImageSerializer(allow_null=True)
    menus = MenusSerializer()
    contact = ContactSerializer()
    social = SocialSerializer()
    seo = SeoSerializer()

    def to_representation(self, site: SiteSettings):
        ctx = self.context
        return {
            "site_name": site.site_name,
            "tagline": site.tagline,
            "logo": image_or_none(site.logo, ctx),
            "logo_dark": image_or_none(site.logo_dark, ctx),
            "favicon": image_or_none(site.favicon, ctx),
            "menus": {"main": menu_tree("main"), "footer": menu_tree("footer")},
            "contact": {
                "email": site.contact_email,
                "phone": site.contact_phone,
                "whatsapp": site.whatsapp_number,
                "address": site.address,
                "map_url": site.map_url,
            },
            "social": {
                "instagram": site.instagram_url,
                "youtube": site.youtube_url,
                "facebook": site.facebook_url,
                "x": site.x_url,
                "tiktok": site.tiktok_url,
                "linkedin": site.linkedin_url,
                "vimeo": site.vimeo_url,
            },
            "seo": seo_for(None, ctx),
        }


class CtaSerializer(serializers.Serializer):
    label = serializers.CharField()
    href = serializers.CharField()


class HeroSerializer(serializers.Serializer):
    heading = serializers.CharField()
    subheading = serializers.CharField(allow_blank=True)
    video = VideoSerializer(allow_null=True)
    poster = ImageSerializer(allow_null=True)
    cta = CtaSerializer(allow_null=True)
    secondary_cta = CtaSerializer(allow_null=True)


class HeadingsSerializer(serializers.Serializer):
    services = serializers.CharField(allow_blank=True)
    services_intro = serializers.CharField(allow_blank=True)
    work = serializers.CharField(allow_blank=True)
    work_intro = serializers.CharField(allow_blank=True)
    clients = serializers.CharField(allow_blank=True)
    testimonials = serializers.CharField(allow_blank=True)
    journal = serializers.CharField(allow_blank=True)
    booking_cta = serializers.CharField(allow_blank=True)
    booking_cta_text = serializers.CharField(allow_blank=True)


def _cta(label, url):
    if not label or not url:
        return None
    return {"label": label, "href": href_for(url) if url.startswith("/") else url}


def latest_posts(context, limit=3):
    if not apps.is_installed("apps.blog"):
        return []
    from apps.blog.serializers import PostCardSerializer, post_card_queryset

    posts = post_card_queryset().order_by("-published_at")[:limit]
    return PostCardSerializer(posts, many=True, context=context).data


class HomeSerializer(serializers.Serializer):
    hero = HeroSerializer()
    headings = HeadingsSerializer()
    featured_projects = ProjectCardSerializer(many=True)
    featured_services = ServiceCardSerializer(many=True)
    clients = ClientSerializer(many=True)
    testimonials = TestimonialSerializer(many=True)
    latest_posts = serializers.SerializerMethodField()
    seo = SeoSerializer()

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_latest_posts(self, home):  # pragma: no cover - documented via to_representation
        return latest_posts(self.context)

    def to_representation(self, home: HomePage):
        ctx = self.context
        video = home.hero_video
        projects = (
            card_queryset().filter(is_featured=True).order_by("featured_order", "-published_at")[:6]
        )
        services = (
            Service.objects.published()
            .filter(is_featured=True)
            .select_related("cover")
            .order_by("featured_order", "order")
        )
        testimonials = testimonial_queryset().filter(is_featured=True)[:6]
        clients = Client.objects.filter(show_logo=True).select_related("logo")[:12]
        return {
            "hero": {
                "heading": home.hero_heading,
                "subheading": home.hero_subheading,
                "video": VideoSerializer(video, context=ctx).data if video else None,
                "poster": image_or_none(home.hero_poster, ctx),
                "cta": _cta(home.hero_cta_label, home.hero_cta_url),
                "secondary_cta": _cta(home.hero_secondary_cta_label, home.hero_secondary_cta_url),
            },
            "headings": {
                "services": home.services_heading,
                "services_intro": home.services_intro,
                "work": home.work_heading,
                "work_intro": home.work_intro,
                "clients": home.clients_heading,
                "testimonials": home.testimonials_heading,
                "journal": home.journal_heading,
                "booking_cta": home.booking_cta_heading,
                "booking_cta_text": home.booking_cta_text,
            },
            "featured_projects": ProjectCardSerializer(projects, many=True, context=ctx).data,
            "featured_services": ServiceCardSerializer(services, many=True, context=ctx).data,
            "clients": ClientSerializer(clients, many=True, context=ctx).data,
            "testimonials": TestimonialSerializer(testimonials, many=True, context=ctx).data,
            "latest_posts": latest_posts(ctx),
            "seo": seo_for(home, ctx, image=home.hero_poster),
        }
