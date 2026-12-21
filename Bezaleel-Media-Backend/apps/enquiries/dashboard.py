from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from django_filters import rest_framework as filters
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_field
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.analytics.models import EnquiryAttribution
from apps.common import roles
from apps.common.activity import log
from apps.common.dashboard import DashboardModelViewSet, dashboard_schema
from apps.common.pagination import DashboardPagination
from apps.common.permissions import IsStaffMember, StaffModelPermissions, staff

from .export import export_enquiries
from .models import BudgetRange, BudgetRangeSet, Enquiry


def staff_users():
    return (
        get_user_model()
        .objects.filter(is_active=True, groups__name__in=roles.STAFF_ROLES)
        .distinct()
    )


class AttributionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnquiryAttribution
        exclude = ["id", "enquiry", "session"]


class EnquirySerializer(serializers.ModelSerializer):
    service_title = serializers.CharField(source="service.title", default="", read_only=True)
    service_slug = serializers.CharField(source="service.slug", default="", read_only=True)
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=get_user_model().objects.all(), allow_null=True, required=False
    )
    assigned_to_name = serializers.SerializerMethodField()
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    has_account = serializers.SerializerMethodField()
    source = serializers.SerializerMethodField()
    attribution = serializers.SerializerMethodField()
    message_count = serializers.IntegerField(read_only=True, default=0)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Enquiry
        fields = [
            "id",
            "reference",
            "kind",
            "kind_label",
            "status",
            "status_label",
            "name",
            "email",
            "phone",
            "service",
            "service_title",
            "service_slug",
            "preferred_date",
            "location",
            "budget",
            "budget_label",
            "budget_version",
            "description",
            "consent",
            "customer",
            "has_account",
            "source",
            "attribution",
            "message_count",
            "assigned_to",
            "assigned_to_name",
            "internal_notes",
            "is_demo",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            f for f in fields if f not in ("status", "assigned_to", "internal_notes")
        ]

    def get_source(self, obj) -> str:
        a = getattr(obj, "attribution", None)
        return (a.last_source or a.last_channel) if a else ""

    @extend_schema_field(AttributionSerializer(allow_null=True))
    def get_attribution(self, obj):
        a = getattr(obj, "attribution", None)
        return AttributionSerializer(a).data if a else None

    def get_has_account(self, obj) -> bool:
        return obj.customer_id is not None

    def get_assigned_to_name(self, obj) -> str:
        return obj.assigned_to.get_full_name() if obj.assigned_to else ""

    def validate_assigned_to(self, user):
        if user is not None and not staff_users().filter(pk=user.pk).exists():
            raise serializers.ValidationError("Assign enquiries to an active staff member.")
        return user


class EnquiryFilter(filters.FilterSet):
    created_after = filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_before = filters.DateFilter(field_name="created_at", lookup_expr="date__lte")
    service = filters.CharFilter(field_name="service__slug")

    class Meta:
        model = Enquiry
        fields = ["status", "kind", "assigned_to", "is_demo", "customer"]

    has_account = filters.BooleanFilter(field_name="customer", lookup_expr="isnull", exclude=True)


class StatsSerializer(serializers.Serializer):
    new = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    this_week = serializers.IntegerField()
    by_status = serializers.DictField(child=serializers.IntegerField())
    by_service = serializers.ListField(child=serializers.DictField())


@dashboard_schema("dashboard enquiries")
class EnquiryViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """The enquiries inbox. Customer details are read-only; staff edit status, assignee, notes."""

    queryset = (
        Enquiry.objects.select_related("service", "assigned_to", "attribution")
        .annotate(message_count=Count("messages"))
        .order_by("-created_at")
    )
    serializer_class = EnquirySerializer
    permission_classes = [IsStaffMember, StaffModelPermissions]
    pagination_class = DashboardPagination
    filterset_class = EnquiryFilter
    search_fields = ["reference", "name", "email", "phone", "description"]
    ordering_fields = ["created_at", "status", "preferred_date"]
    http_method_names = ["get", "patch", "head", "options"]

    def perform_update(self, serializer):
        before = serializer.instance.status
        obj = serializer.save()
        note = f"Status {before} → {obj.status}" if before != obj.status else ""
        log(self.request.user, "updated", obj, note=note)
        if before != obj.status:
            from apps.customers.emails import status_changed

            transaction.on_commit(lambda: status_changed(obj))

    @extend_schema(
        tags=["dashboard enquiries"],
        parameters=[OpenApiParameter("format", str, enum=["csv", "xlsx"])],
        responses={
            (200, "text/csv"): OpenApiTypes.BINARY,
            (
                200,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ): OpenApiTypes.BINARY,
        },
    )
    @action(detail=False, methods=["get"], permission_classes=staff(roles.EXPORT_ENQUIRIES))
    def export(self, request):
        fmt = request.query_params.get("format", "csv")
        if fmt not in ("csv", "xlsx"):
            raise ValidationError({"format": ["Choose csv or xlsx."]})
        queryset = self.filter_queryset(self.get_queryset())
        log(request.user, "exported", None, label=f"{queryset.count()} enquiries ({fmt})")
        return export_enquiries(queryset, fmt)

    @extend_schema(tags=["dashboard enquiries"], responses=StatsSerializer)
    @action(detail=False, methods=["get"], pagination_class=None)
    def stats(self, request):
        qs = Enquiry.objects.exclude(status=Enquiry.Status.SPAM)
        by_status = dict(
            qs.values_list("status").annotate(n=Count("id")).values_list("status", "n")
        )
        by_service = (
            qs.filter(service__isnull=False)
            .values("service__title")
            .annotate(count=Count("id"))
            .order_by("-count")
        )
        week_ago = timezone.now() - timedelta(days=7)
        return Response(
            {
                "new": by_status.get("new", 0),
                "in_progress": by_status.get("in_progress", 0),
                "this_week": qs.filter(created_at__gte=week_ago).count(),
                "by_status": by_status,
                "by_service": [
                    {"service": r["service__title"], "count": r["count"]} for r in by_service
                ],
            }
        )


# Budget bands (price versions) ---------------------------------------------------


class BudgetRangeSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = BudgetRange
        fields = ["id", "label", "min_amount", "max_amount", "order", "is_active"]
        extra_kwargs = {"label": {"required": False}}

    def validate(self, attrs):
        lo, hi = attrs.get("min_amount"), attrs.get("max_amount")
        if lo is not None and hi is not None and lo >= hi:
            raise serializers.ValidationError("The maximum must be more than the minimum.")
        return attrs


class BudgetRangeSetSerializer(serializers.ModelSerializer):
    ranges = BudgetRangeSerializer(many=True, required=False)
    enquiry_count = serializers.SerializerMethodField()

    class Meta:
        model = BudgetRangeSet
        fields = [
            "id",
            "name",
            "currency",
            "effective_from",
            "notes",
            "is_active",
            "ranges",
            "enquiry_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["is_active", "created_at", "updated_at"]

    def get_enquiry_count(self, obj) -> int:
        return Enquiry.objects.filter(budget__range_set=obj).count()

    def _save_ranges(self, range_set, ranges):
        if ranges is None:
            return
        keep = []
        for i, data in enumerate(ranges):
            data.setdefault("order", i)
            pk = data.pop("id", None)
            band = range_set.ranges.filter(pk=pk).first() if pk else None
            band = band or BudgetRange(range_set=range_set)
            for k, v in data.items():
                setattr(band, k, v)
            if "label" not in data or not data.get("label"):
                band.label = ""
            band.save()
            keep.append(band.pk)
        # Bands already used by enquiries are deactivated rather than deleted.
        for band in range_set.ranges.exclude(pk__in=keep):
            if band.enquiries.exists():
                band.is_active = False
                band.save(update_fields=["is_active"])
            else:
                band.delete()

    @transaction.atomic
    def create(self, validated_data):
        ranges = validated_data.pop("ranges", None)
        range_set = super().create(validated_data)
        self._save_ranges(range_set, ranges)
        return range_set

    @transaction.atomic
    def update(self, instance, validated_data):
        ranges = validated_data.pop("ranges", None)
        range_set = super().update(instance, validated_data)
        self._save_ranges(range_set, ranges)
        return range_set


class DuplicateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80)


@dashboard_schema("dashboard budget bands")
class BudgetRangeSetViewSet(DashboardModelViewSet):
    """Price versions for the budget field. Staff can read; Administrators edit and activate."""

    queryset = BudgetRangeSet.objects.prefetch_related("ranges")
    serializer_class = BudgetRangeSetSerializer
    pagination_class = None

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.is_active:
            raise ValidationError({"non_field_errors": ["Activate another version first."]})
        if Enquiry.objects.filter(budget__range_set=obj).exists():
            raise ValidationError(
                {"non_field_errors": ["Enquiries use this version, so it's kept for the record."]}
            )
        return super().destroy(request, *args, **kwargs)

    @extend_schema(tags=["dashboard budget bands"], request=None)
    @action(detail=True, methods=["post"], permission_classes=staff(roles.MANAGE_SETTINGS))
    def activate(self, request, pk=None):
        obj = self.get_object()
        if not obj.ranges.filter(is_active=True).exists():
            raise ValidationError({"non_field_errors": ["Add at least one band first."]})
        obj.activate()
        log(request.user, "published", obj, note="Activated budget bands")
        return Response(self.get_serializer(obj).data)

    @extend_schema(tags=["dashboard budget bands"], request=DuplicateSerializer)
    @action(detail=True, methods=["post"], permission_classes=staff(roles.MANAGE_SETTINGS))
    def duplicate(self, request, pk=None):
        source = self.get_object()
        data = DuplicateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with transaction.atomic():
            copy = BudgetRangeSet.objects.create(
                name=data.validated_data["name"], currency=source.currency, notes=source.notes
            )
            BudgetRange.objects.bulk_create(
                BudgetRange(
                    range_set=copy,
                    label=r.label,
                    min_amount=r.min_amount,
                    max_amount=r.max_amount,
                    order=r.order,
                    is_active=r.is_active,
                )
                for r in source.ranges.all()
            )
        log(request.user, "created", copy, note=f"Copied from {source.name}")
        return Response(self.get_serializer(copy).data, status=201)
