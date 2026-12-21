"""Base viewsets for the staff dashboard API."""

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from . import roles, workflow
from .activity import log
from .pagination import DashboardPagination
from .permissions import IsStaffMember, StaffModelPermissions, staff
from .preview import PreviewLinkSerializer, make_link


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


class RejectSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=1000, allow_blank=True, required=False, default="")


class WorkflowViewSet(DashboardModelViewSet):
    """Dashboard CRUD for publishable content, with the publishing workflow actions.

    New items are always drafts. Editors may only edit drafts and items in review;
    publishing, unpublishing, rejecting and editing live items need a Publisher.
    """

    preview_content_type = None  # e.g. "portfolio.project"

    def perform_create(self, serializer):
        user = self.request.user
        obj = serializer.save(status="draft", created_by=user, updated_by=user)
        log(user, "created", obj)

    def perform_update(self, serializer):
        obj = serializer.instance
        if obj.status == "published" and not self.request.user.has_perm(roles.PUBLISH):
            raise PermissionDenied(
                "Published items can only be edited by a Publisher. "
                "Ask a Publisher or unpublish it first."
            )
        obj = serializer.save(updated_by=self.request.user)
        log(self.request.user, "updated", obj)

    def _respond(self, obj):
        return Response(self.get_serializer(self.get_queryset().get(pk=obj.pk)).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], permission_classes=staff())
    def submit(self, request, pk=None):
        return self._respond(workflow.submit(self.get_object(), request.user))

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], permission_classes=staff(roles.PUBLISH))
    def publish(self, request, pk=None):
        return self._respond(workflow.publish(self.get_object(), request.user))

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], permission_classes=staff(roles.PUBLISH))
    def unpublish(self, request, pk=None):
        return self._respond(workflow.unpublish(self.get_object(), request.user))

    @extend_schema(request=RejectSerializer)
    @action(detail=True, methods=["post"], permission_classes=staff(roles.PUBLISH))
    def reject(self, request, pk=None):
        data = RejectSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        obj = workflow.reject(self.get_object(), request.user, data.validated_data["note"])
        return self._respond(obj)

    @extend_schema(request=None, responses=PreviewLinkSerializer)
    @action(detail=True, methods=["post"], url_path="preview-link", permission_classes=staff())
    def preview_link(self, request, pk=None):
        if not self.preview_content_type:
            return Response(
                {"detail": "This content has no public page to preview."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        obj = self.get_object()
        return Response(PreviewLinkSerializer(make_link(self.preview_content_type, obj.pk)).data)
