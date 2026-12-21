"""Public /site/ and /home/, and the dashboard editors for settings, homepage and menus."""

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.pages.models import Page

from . import roles
from .activity import log
from .content_serializers import image_field
from .models import HomePage, Menu, MenuItem, SiteSettings
from .permissions import IsStaffMember, staff
from .preview import PreviewLinkSerializer, make_link
from .public import PublicAPIView
from .refs import image_or_none
from .seo import SeoEditableMixin
from .site_serializers import HomeSerializer, SiteSerializer, item_href


@extend_schema(tags=["public"], responses=SiteSerializer)
class SiteView(PublicAPIView):
    def get(self, request):
        site = SiteSettings.objects.select_related(
            "logo", "logo_dark", "favicon", "default_share_image"
        ).get_or_create(pk=1)[0]
        return Response(SiteSerializer(site, context={"request": request}).data)


@extend_schema(tags=["public"], responses=HomeSerializer)
class HomeView(PublicAPIView):
    def get(self, request):
        home = HomePage.objects.select_related(
            "hero_video__poster", "hero_poster", "share_image"
        ).get_or_create(pk=1)[0]
        return Response(HomeSerializer(home, context={"request": request}).data)


# Dashboard: site settings ------------------------------------------------------


class SettingsEditSerializer(serializers.ModelSerializer):
    logo = image_field()
    logo_dark = image_field()
    favicon = image_field()
    default_share_image = image_field()
    images = serializers.SerializerMethodField()

    class Meta:
        model = SiteSettings
        exclude = ["created_at"]
        read_only_fields = ["updated_at"]

    def get_images(self, obj) -> dict:
        names = ("logo", "logo_dark", "favicon", "default_share_image")
        return {n: image_or_none(getattr(obj, n), self.context) for n in names}

    def validate_enquiry_notification_emails(self, value):
        from django.core.validators import validate_email

        emails = [e.strip() for e in value.split(",") if e.strip()]
        for email in emails:
            try:
                validate_email(email)
            except Exception as exc:  # noqa: BLE001
                raise serializers.ValidationError(
                    f"'{email}' isn't a valid email address."
                ) from exc
        return ", ".join(emails)


class SettingsView(APIView):
    permission_classes = staff(roles.MANAGE_SETTINGS)

    @extend_schema(tags=["dashboard site"], responses=SettingsEditSerializer)
    def get(self, request):
        return Response(
            SettingsEditSerializer(SiteSettings.load(), context={"request": request}).data
        )

    @extend_schema(
        tags=["dashboard site"], request=SettingsEditSerializer, responses=SettingsEditSerializer
    )
    def put(self, request):
        return self._save(request, partial=False)

    @extend_schema(
        tags=["dashboard site"], request=SettingsEditSerializer, responses=SettingsEditSerializer
    )
    def patch(self, request):
        return self._save(request, partial=True)

    def _save(self, request, partial):
        serializer = SettingsEditSerializer(
            SiteSettings.load(), data=request.data, partial=partial, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        obj = serializer.save()
        log(request.user, "updated", obj, label="Site settings")
        return Response(serializer.data)


# Dashboard: homepage -----------------------------------------------------------


class HomeEditSerializer(SeoEditableMixin, serializers.ModelSerializer):
    hero_poster = image_field()
    hero_poster_image = serializers.SerializerMethodField()
    updated_by_name = serializers.SerializerMethodField()

    class Meta:
        model = HomePage
        exclude = ["created_at", "seo_title", "seo_description", "share_image", "updated_by"]
        read_only_fields = ["updated_at"]

    def get_hero_poster_image(self, obj) -> dict | None:
        return image_or_none(obj.hero_poster, self.context)

    def get_updated_by_name(self, obj) -> str:
        return obj.updated_by.get_full_name() if obj.updated_by else ""

    def update(self, instance, validated_data):
        seo = validated_data.pop("seo", None)
        if seo:
            self.apply_seo(instance, seo)
        return super().update(instance, validated_data)


class HomeEditView(APIView):
    """The homepage goes live on save (it is a single page, not a draft)."""

    permission_classes = [IsStaffMember]

    @extend_schema(tags=["dashboard site"], responses=HomeEditSerializer)
    def get(self, request):
        return Response(HomeEditSerializer(HomePage.load(), context={"request": request}).data)

    @extend_schema(
        tags=["dashboard site"], request=HomeEditSerializer, responses=HomeEditSerializer
    )
    def put(self, request):
        return self._save(request, partial=False)

    @extend_schema(
        tags=["dashboard site"], request=HomeEditSerializer, responses=HomeEditSerializer
    )
    def patch(self, request):
        return self._save(request, partial=True)

    def _save(self, request, partial):
        if not request.user.has_perm(roles.MANAGE_HOME):
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Only a Publisher can change the homepage.")
        serializer = HomeEditSerializer(
            HomePage.load(), data=request.data, partial=partial, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        obj = serializer.save(updated_by=request.user)
        log(request.user, "updated", obj, label="Homepage")
        return Response(serializer.data)


@extend_schema(tags=["dashboard site"], request=None, responses=PreviewLinkSerializer)
class HomePreviewLinkView(APIView):
    permission_classes = [IsStaffMember]

    def post(self, request):
        return Response(
            PreviewLinkSerializer(make_link("common.homepage", HomePage.load().pk)).data
        )


# Dashboard: menus ---------------------------------------------------------------


class MenuItemWriteSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=60)
    page = serializers.PrimaryKeyRelatedField(
        queryset=Page.objects.all(), required=False, allow_null=True
    )
    url = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    open_in_new_tab = serializers.BooleanField(required=False, default=False)
    children = serializers.ListField(child=serializers.DictField(), required=False, default=list)

    def validate(self, attrs):
        has_page, has_url = bool(attrs.get("page")), bool(attrs.get("url", "").strip())
        if has_page == has_url:
            raise serializers.ValidationError(
                f"'{attrs['label']}' needs either a page or a URL (not both)."
            )
        url = attrs.get("url", "").strip()
        if url and not url.startswith(("/", "https://", "http://", "mailto:", "tel:")):
            raise serializers.ValidationError(
                f"'{attrs['label']}': links start with /, https://, mailto: or tel:."
            )
        return attrs


class MenuOutItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    label = serializers.CharField()
    page = serializers.IntegerField(allow_null=True)
    url = serializers.CharField(allow_blank=True)
    href = serializers.CharField()
    open_in_new_tab = serializers.BooleanField()
    children = serializers.ListField(child=serializers.DictField())


class MenuOutSerializer(serializers.Serializer):
    location = serializers.CharField()
    name = serializers.CharField()
    items = MenuOutItemSerializer(many=True)


def menu_data(menu):
    items = list(menu.items.select_related("page").order_by("order", "id"))

    def node(item):
        return {
            "id": item.pk,
            "label": item.label,
            "page": item.page_id,
            "url": item.url,
            "href": item_href(item),
            "open_in_new_tab": item.open_in_new_tab,
            "children": [node(c) for c in items if c.parent_id == item.pk],
        }

    return {
        "location": menu.location,
        "name": menu.name,
        "items": [node(i) for i in items if i.parent_id is None],
    }


def ensure_menus():
    for location, label in Menu.Location.choices:
        Menu.objects.get_or_create(location=location, defaults={"name": label})


@extend_schema(tags=["dashboard site"], responses=MenuOutSerializer(many=True))
class MenuListView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request):
        ensure_menus()
        return Response([menu_data(m) for m in Menu.objects.order_by("location")])


class MenuEditView(APIView):
    """Replace a whole menu tree in one go (atomic). One level of nesting."""

    permission_classes = staff(roles.MANAGE_MENUS)

    @extend_schema(
        tags=["dashboard site"],
        request=MenuItemWriteSerializer(many=True),
        responses=MenuOutSerializer,
    )
    def put(self, request, location):
        if location not in Menu.Location.values:
            raise ValidationError({"location": ["Choose the main or footer menu."]})
        ensure_menus()
        menu = Menu.objects.get(location=location)
        top = MenuItemWriteSerializer(data=request.data, many=True)
        top.is_valid(raise_exception=True)
        tree = []
        for item in top.validated_data:
            children = MenuItemWriteSerializer(data=item.pop("children", []), many=True)
            children.is_valid(raise_exception=True)
            if any(c.get("children") for c in children.validated_data):
                raise ValidationError({"non_field_errors": ["Menus can only be two levels deep."]})
            tree.append((item, children.validated_data))
        with transaction.atomic():
            menu.items.all().delete()
            for i, (item, children) in enumerate(tree):
                parent = MenuItem.objects.create(menu=menu, order=i, **item)
                for j, child in enumerate(children):
                    child.pop("children", None)
                    MenuItem.objects.create(menu=menu, parent=parent, order=j, **child)
        log(request.user, "updated", menu)
        return Response(menu_data(menu))
