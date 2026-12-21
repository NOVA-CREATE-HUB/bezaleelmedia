"""Staff side of the customer portal: threads, quotes, files and the customer list."""

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Max
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import roles
from apps.common.activity import log
from apps.common.pagination import DashboardPagination
from apps.common.permissions import HasPerm, IsStaffMember, staff
from apps.enquiries.models import Enquiry
from apps.media_library import uploads

from . import emails
from .models import EnquiryMessage, Quote
from .serializers import MessageSerializer, QuoteSerializer, ReferenceFileSerializer

TAG = ["dashboard enquiries"]


class StaffMessageSerializer(MessageSerializer):
    is_internal = serializers.BooleanField(required=False, default=False)

    class Meta(MessageSerializer.Meta):
        fields = [*MessageSerializer.Meta.fields, "is_internal"]


class EnquiryMessagesView(APIView):
    """The full thread, including internal notes (which the customer never sees)."""

    permission_classes = [IsStaffMember, HasPerm("customers.view_enquirymessage")]

    @extend_schema(tags=TAG, responses=StaffMessageSerializer(many=True))
    def get(self, request, pk):
        enquiry = get_object_or_404(Enquiry, pk=pk)
        qs = enquiry.messages.select_related("author", "enquiry")
        return Response(StaffMessageSerializer(qs, many=True).data)

    @extend_schema(
        tags=TAG, request=StaffMessageSerializer, responses={201: StaffMessageSerializer}
    )
    def post(self, request, pk):
        if not request.user.has_perm("customers.add_enquirymessage"):
            raise ValidationError({"detail": "Your role doesn't allow this action."})
        enquiry = get_object_or_404(Enquiry, pk=pk)
        serializer = StaffMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = EnquiryMessage.objects.create(
            enquiry=enquiry,
            author=request.user,
            body=serializer.validated_data["body"].strip(),
            is_internal=serializer.validated_data["is_internal"],
        )
        if not message.is_internal:
            log(request.user, "messaged", enquiry)
            transaction.on_commit(lambda: emails.message_to_customer(message))
        return Response(StaffMessageSerializer(message).data, status=201)


class QuoteCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Quote
        fields = ["amount", "currency", "description", "document", "valid_until"]
        extra_kwargs = {"document": {"required": False}}

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Enter an amount above zero.")
        return value

    def validate_valid_until(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("The quote must be valid until today or later.")
        return value

    def validate_document(self, value):
        if value:
            uploads.check("document", value.name, value.content_type, value.size)
        return value


class EnquiryQuotesView(APIView):
    permission_classes = [IsStaffMember, HasPerm("customers.view_quote")]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    @extend_schema(tags=TAG, responses=QuoteSerializer(many=True))
    def get(self, request, pk):
        enquiry = get_object_or_404(Enquiry, pk=pk)
        return Response(
            QuoteSerializer(enquiry.quotes.all(), many=True, context={"request": request}).data
        )

    @extend_schema(tags=TAG, request=QuoteCreateSerializer, responses={201: QuoteSerializer})
    def post(self, request, pk):
        if not request.user.has_perm("customers.add_quote"):
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Only a Publisher can send quotes.")
        enquiry = get_object_or_404(Enquiry, pk=pk)
        serializer = QuoteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            quote = serializer.save(enquiry=enquiry, sent_by=request.user)
            if enquiry.status in (Enquiry.Status.NEW, Enquiry.Status.IN_PROGRESS):
                enquiry.status = Enquiry.Status.QUOTED
                enquiry.save(update_fields=["status", "updated_at"])
            log(request.user, "quoted", enquiry, note=f"{quote.currency} {quote.amount:,.2f}")
        transaction.on_commit(lambda: emails.quote_sent(quote))
        return Response(QuoteSerializer(quote, context={"request": request}).data, status=201)


@extend_schema(tags=TAG, request=None, responses=QuoteSerializer)
class QuoteWithdrawView(APIView):
    permission_classes = staff("customers.change_quote")

    def post(self, request, pk, quote_id):
        quote = get_object_or_404(Quote, pk=quote_id, enquiry_id=pk)
        if quote.status != Quote.Status.SENT:
            raise ValidationError({"non_field_errors": ["Only open quotes can be withdrawn."]})
        quote.status = Quote.Status.WITHDRAWN
        quote.save(update_fields=["status", "updated_at"])
        log(request.user, "updated", quote.enquiry, note="Quote withdrawn")
        return Response(QuoteSerializer(quote, context={"request": request}).data)


@extend_schema(tags=TAG, responses=ReferenceFileSerializer(many=True))
class EnquiryFilesView(APIView):
    permission_classes = [IsStaffMember, HasPerm("customers.view_referencefile")]

    def get(self, request, pk):
        enquiry = get_object_or_404(Enquiry, pk=pk)
        files = enquiry.reference_files.all()
        return Response(
            ReferenceFileSerializer(files, many=True, context={"request": request}).data
        )


class CustomerRowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    email = serializers.EmailField()
    phone = serializers.CharField()
    organisation = serializers.CharField()
    email_verified = serializers.BooleanField()
    is_active = serializers.BooleanField()
    bookings = serializers.IntegerField()
    last_booking_at = serializers.DateTimeField(allow_null=True)
    date_joined = serializers.DateTimeField()

    def to_representation(self, user):
        profile = getattr(user, "customer_profile", None)
        return {
            "id": user.pk,
            "name": user.name,
            "email": user.email,
            "phone": profile.phone if profile else "",
            "organisation": profile.organisation if profile else "",
            "email_verified": bool(profile and profile.email_verified_at),
            "is_active": user.is_active,
            "bookings": user.booking_count,
            "last_booking_at": user.last_booking_at,
            "date_joined": user.date_joined,
        }


@extend_schema(tags=["dashboard customers"])
class CustomerListView(ListAPIView):
    """Customer accounts with their booking counts (Administrator / Publisher)."""

    permission_classes = staff(roles.MANAGE_CUSTOMERS)
    serializer_class = CustomerRowSerializer
    pagination_class = DashboardPagination
    search_fields = ["name", "email", "customer_profile__organisation"]
    ordering_fields = ["date_joined", "name", "booking_count"]
    filterset_fields = ["is_active"]

    def get_queryset(self):
        return (
            get_user_model()
            .objects.filter(groups__name=roles.CUSTOMER)
            .select_related("customer_profile")
            .annotate(booking_count=Count("bookings"), last_booking_at=Max("bookings__created_at"))
            .order_by("-date_joined")
        )
