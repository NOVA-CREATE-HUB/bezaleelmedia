"""Dashboard landing page, staff user management and the activity log."""

import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import transaction
from django.db.models import Count, Q
from django_filters import rest_framework as filters
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import roles
from apps.common.activity import log
from apps.common.dashboard import dashboard_schema
from apps.common.models import ActivityLog
from apps.common.pagination import DashboardPagination
from apps.common.permissions import IsStaffMember, staff
from apps.common.roles import role_of

ROLE_GROUPS = {
    "editor": roles.EDITOR,
    "publisher": roles.PUBLISHER,
    "administrator": roles.ADMINISTRATOR,
}


# Overview ---------------------------------------------------------------------------


def content_models():
    from django.apps import apps

    names = ["portfolio.Project", "services.Service", "pages.Page", "clients.Testimonial"]
    if apps.is_installed("apps.blog"):
        names.append("blog.Post")
    return [apps.get_model(n) for n in names]


class ActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    action_label = serializers.CharField(source="get_action_display")
    object_type = serializers.SerializerMethodField()

    class Meta:
        model = ActivityLog
        fields = [
            "id", "actor", "actor_name", "action", "action_label", "object_type", "object_id",
            "object_label", "note", "created_at",
        ]  # fmt: skip

    def get_actor_name(self, obj) -> str:
        return obj.actor.get_full_name() if obj.actor else "System"

    def get_object_type(self, obj) -> str:
        return obj.content_type.model if obj.content_type else ""


@extend_schema(
    tags=["dashboard overview"],
    responses=OpenApiTypes.OBJECT,
    description="Everything the dashboard landing page needs, in one call.",
)
class OverviewView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request):
        from apps.enquiries.models import Enquiry
        from apps.media_library.models import MediaAsset

        counts, review_queue = {}, []
        for model in content_models():
            label = model._meta.verbose_name_plural.replace(" ", "_")
            c = model.objects.aggregate(
                total=Count("id"),
                published=Count("id", filter=Q(status="published")),
                draft=Count("id", filter=Q(status="draft")),
                in_review=Count("id", filter=Q(status="in_review")),
            )
            counts[label] = c
            for item in model.objects.filter(status="in_review").order_by("-updated_at")[:10]:
                review_queue.append({
                    "type": model._meta.model_name, "id": item.pk, "title": str(item),
                    "updated_at": item.updated_at,
                    "updated_by": item.updated_by.get_full_name() if item.updated_by_id else "",
                })  # fmt: skip
        review_queue.sort(key=lambda i: i["updated_at"], reverse=True)
        enquiries = Enquiry.objects.exclude(status="spam")
        recent = enquiries.select_related("service").order_by("-created_at")[:5]
        activity = ActivityLog.objects.select_related("actor", "content_type")[:10]
        return Response({
            "greeting_name": request.user.get_short_name(),
            "role": role_of(request.user),
            "counts": counts,
            "media": {
                "total": MediaAsset.objects.count(),
                "missing_alt_text": MediaAsset.objects.filter(
                    kind="image", is_decorative=False, alt_text=""
                ).count(),
            },
            "enquiries": {
                "new": enquiries.filter(status="new").count(),
                "open": enquiries.filter(status__in=("new", "in_progress", "quoted")).count(),
                "recent": [
                    {"id": e.pk, "reference": e.reference, "name": e.name, "kind": e.kind,
                     "service": e.service.title if e.service else "", "status": e.status,
                     "created_at": e.created_at}
                    for e in recent
                ],
            },  # fmt: skip
            "review_queue": review_queue[:10],
            "recent_activity": ActivitySerializer(activity, many=True).data
            if request.user.has_perm(roles.VIEW_ACTIVITY) else [],
        })  # fmt: skip


# Users ------------------------------------------------------------------------------


class RoleField(serializers.ChoiceField):
    """Reads the user's role from their group; writes it back as `role`."""

    def __init__(self, **kwargs):
        super().__init__(source="*", **kwargs)

    def to_representation(self, user):
        return role_of(user)

    def to_internal_value(self, data):
        return {"role": super().to_internal_value(data)}


class StaffUserSerializer(serializers.ModelSerializer):
    role = RoleField(choices=list(ROLE_GROUPS))
    last_login = serializers.DateTimeField(read_only=True)

    class Meta:
        model = get_user_model()
        fields = ["id", "name", "email", "role", "is_active", "last_login", "date_joined"]
        read_only_fields = ["date_joined", "last_login"]

    def validate_email(self, value):
        value = value.strip().lower()
        qs = get_user_model().objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Someone already uses this email.")
        return value

    def validate(self, attrs):
        request = self.context["request"]
        user = self.instance
        if user is None:
            return attrs
        demoting = "role" in attrs and attrs["role"] != "administrator"
        deactivating = attrs.get("is_active") is False
        if user == request.user and (demoting or deactivating):
            raise ValidationError(
                {"non_field_errors": ["You can't remove your own administrator access."]}
            )
        if role_of(user) == "administrator" and (demoting or deactivating) and last_admin(user):
            raise ValidationError(
                {"non_field_errors": ["Bezaleel needs at least one active administrator."]}
            )
        return attrs

    @transaction.atomic
    def create(self, data):
        role = data.pop("role")
        user = get_user_model().objects.create_user(password=secrets.token_urlsafe(24), **data)
        set_role(user, role)
        return user

    @transaction.atomic
    def update(self, user, data):
        role = data.pop("role", None)
        user = super().update(user, data)
        if role:
            set_role(user, role)
        return user


def set_role(user, role):
    staff_groups = Group.objects.filter(name__in=roles.STAFF_ROLES)
    user.groups.remove(*staff_groups)
    user.groups.add(Group.objects.get(name=ROLE_GROUPS[role]))


def last_admin(user) -> bool:
    others = (
        get_user_model()
        .objects.filter(is_active=True)
        .filter(Q(groups__name=roles.ADMINISTRATOR) | Q(is_superuser=True))
        .exclude(pk=user.pk)
    )
    return not others.exists()


class StaffUserFilter(filters.FilterSet):
    role = filters.ChoiceFilter(choices=[(k, k) for k in ROLE_GROUPS], method="by_role")

    class Meta:
        model = get_user_model()
        fields = ["is_active", "role"]

    def by_role(self, qs, name, value):
        return qs.filter(groups__name=ROLE_GROUPS[value])


@dashboard_schema("dashboard users")
class StaffUserViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Staff accounts (Administrator only). Deactivate instead of deleting."""

    permission_classes = staff(roles.MANAGE_USERS)
    serializer_class = StaffUserSerializer
    pagination_class = DashboardPagination
    http_method_names = ["get", "post", "patch"]
    filterset_class = StaffUserFilter
    search_fields = ["name", "email"]
    ordering_fields = ["name", "email", "last_login", "date_joined"]

    def get_queryset(self):
        return (
            get_user_model()
            .objects.filter(Q(groups__name__in=roles.STAFF_ROLES) | Q(is_superuser=True))
            .distinct()
            .prefetch_related("groups")
            .order_by("name", "email")
        )

    def perform_create(self, serializer):
        from apps.customers.emails import password_reset

        user = serializer.save()
        log(self.request.user, "created", user, note=f"Role: {role_of(user)}")
        transaction.on_commit(lambda: password_reset(user))

    def perform_update(self, serializer):
        user = serializer.save()
        log(self.request.user, "updated", user, note=f"Role: {role_of(user)}")

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["post"], url_path="send-password-link")
    def send_password_link(self, request, pk=None):
        from apps.customers.emails import password_reset

        password_reset(self.get_object())
        return Response(status=204)


# Activity ---------------------------------------------------------------------------


class ActivityFilter(filters.FilterSet):
    since = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    until = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lt")
    type = filters.CharFilter(field_name="content_type__model")

    class Meta:
        model = ActivityLog
        fields = ["actor", "action", "type", "since", "until"]


@dashboard_schema("dashboard activity")
class ActivityViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Who did what and when (Administrator only)."""

    permission_classes = staff(roles.VIEW_ACTIVITY)
    serializer_class = ActivitySerializer
    pagination_class = DashboardPagination
    filterset_class = ActivityFilter
    search_fields = ["object_label", "note"]
    queryset = ActivityLog.objects.select_related("actor", "content_type").order_by("-created_at")
