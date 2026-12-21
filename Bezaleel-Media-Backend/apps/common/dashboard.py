"""Base viewsets for the staff dashboard API."""

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .activity import log
from .pagination import DashboardPagination
from .permissions import IsStaffMember, StaffModelPermissions


class ReorderSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)


class DashboardModelViewSet(viewsets.ModelViewSet):
    """CRUD with model permissions and activity logging."""

    permission_classes = [IsStaffMember, StaffModelPermissions]
    pagination_class = DashboardPagination
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def perform_create(self, serializer):
        obj = serializer.save()
        log(self.request.user, "created", obj)

    def perform_update(self, serializer):
        obj = serializer.save()
        log(self.request.user, "updated", obj)

    def perform_destroy(self, instance):
        label = str(instance)
        instance.delete()
        log(self.request.user, "deleted", None, label=label)


class ReorderMixin:
    """POST {type}/reorder/ {ids: [...]}: sets `order_field` to each id's position."""

    order_field = "order"

    @extend_schema(request=ReorderSerializer, responses={204: None})
    @action(detail=False, methods=["post"])
    def reorder(self, request):
        serializer = ReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]
        model = self.get_queryset().model
        if not request.user.has_perm(f"{model._meta.app_label}.change_{model._meta.model_name}"):
            return Response(
                {"detail": "Your role doesn't allow this action."}, status=status.HTTP_403_FORBIDDEN
            )
        found = model.objects.in_bulk(ids)
        for position, pk in enumerate(ids):
            if pk in found:
                setattr(found[pk], self.order_field, position)
        model.objects.bulk_update(found.values(), [self.order_field])
        return Response(status=status.HTTP_204_NO_CONTENT)


def dashboard_schema(tag):
    """Group a viewset's operations under one Swagger tag."""
    return extend_schema_view(
        **{
            name: extend_schema(tags=[tag])
            for name in (
                "list",
                "create",
                "retrieve",
                "partial_update",
                "destroy",
            )
        }
    )
