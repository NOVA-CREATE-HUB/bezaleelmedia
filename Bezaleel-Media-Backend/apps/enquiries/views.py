import uuid

from django.db import transaction
from django.utils import timezone
from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken

from apps.analytics.collect import attribute_enquiry
from apps.common.models import SiteSettings
from apps.common.public import PublicAPIView
from apps.common.roles import role_of
from apps.common.throttling import ClientScopedRateThrottle, forwarded_client_ip
from apps.services.models import Service

from .models import BudgetRangeSet, Enquiry
from .notify import notify_new_enquiry
from .serializers import (
    EnquiryCreatedSerializer,
    EnquiryCreateSerializer,
    EnquiryOptionsSerializer,
)


def create_enquiry(data, request, customer=None) -> Enquiry:
    """Shared by the public form and the customer portal."""
    data = {k: v for k, v in data.items() if k != "website"}
    enquiry = Enquiry.objects.create(
        **data,
        client_ip=forwarded_client_ip(request) or None,
        customer=customer,
    )
    attribute_enquiry(enquiry, request)
    transaction.on_commit(lambda: notify_new_enquiry(enquiry))
    return enquiry


class OptionalJWTAuthentication(JWTAuthentication):
    """A stale or broken token must never stop a visitor from booking: treat it as a guest."""

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except InvalidToken:
            return None


class OptionalJWTScheme(SimpleJWTScheme):
    """Documents the optional token like the normal bearer token."""

    target_class = OptionalJWTAuthentication
    name = "optionalJwtAuth"


@extend_schema(
    tags=["public"], request=EnquiryCreateSerializer, responses={201: EnquiryCreatedSerializer}
)
class EnquiryCreateView(PublicAPIView):
    """Book a Project / Contact form. Throttled per visitor (5 an hour)."""

    throttle_classes = [ClientScopedRateThrottle]
    throttle_scope = "enquiries"
    # A signed-in customer's token (sent by the frontend server) links the booking to them.
    authentication_classes = [OptionalJWTAuthentication]

    def throttled(self, request, wait):
        from rest_framework.exceptions import Throttled

        raise Throttled(wait, detail="Too many submissions. Please try again in a few minutes.")

    def post(self, request):
        serializer = EnquiryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("website"):
            # Honeypot filled: look successful, store nothing.
            fake = f"BZL-{timezone.now().year}-{uuid.uuid4().int % 9000 + 1000}"
            return Response({"reference": fake}, status=status.HTTP_201_CREATED)
        enquiry = create_enquiry(
            serializer.validated_data, request, customer=self.customer(request)
        )
        return Response({"reference": enquiry.reference}, status=status.HTTP_201_CREATED)

    def customer(self, request):
        user = request.user
        return user if user.is_authenticated and role_of(user) == "customer" else None


@extend_schema(tags=["public"], responses=EnquiryOptionsSerializer)
class EnquiryOptionsView(PublicAPIView):
    """Choices for the booking form: live services and the active budget bands."""

    def get(self, request):
        current = BudgetRangeSet.current()
        ranges = current.ranges.filter(is_active=True) if current else []
        return Response(
            {
                "services": [
                    {"slug": s.slug, "title": s.title}
                    for s in Service.objects.published().order_by("order", "title")
                ],
                "budget_ranges": [{"id": r.pk, "label": r.label} for r in ranges],
                "budget_version": current.name if current else "",
                "booking_intro": SiteSettings.load().booking_intro,
            }
        )
