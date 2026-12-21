"""The customer portal API (/api/v1/account/)."""

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.tokens import issue_tokens
from apps.common.activity import log
from apps.common.permissions import IsCustomer
from apps.common.roles import role_of
from apps.common.throttling import ClientScopedRateThrottle, LoginRateThrottle
from apps.enquiries.models import Enquiry
from apps.media_library import uploads

from . import emails, services
from .models import EnquiryMessage, Quote, ReferenceFile
from .serializers import (
    BookingDetailSerializer,
    BookingSerializer,
    CustomerLoginResponseSerializer,
    CustomerLoginSerializer,
    CustomerMeSerializer,
    CustomerPasswordChangeSerializer,
    DeleteAccountSerializer,
    DetailSerializer,
    EmailSerializer,
    MessageSerializer,
    PasswordResetConfirmSerializer,
    QuoteResponseSerializer,
    ReferenceFileSerializer,
    RegisterSerializer,
    ReviewSerializer,
    TokenSerializer,
    check_password,
)
from .tokens import read_verification_token

TAG = ["customer portal"]
CHECK_EMAIL = "Thanks! Check your email to confirm your address and finish setting up your account."
RESET_SENT = "If an account uses that email, we've sent a link to reset the password."


class PublicAccountView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ClientScopedRateThrottle]
    throttle_scope = "account"


@extend_schema(tags=TAG, request=RegisterSerializer, responses={201: DetailSerializer})
class RegisterView(PublicAccountView):
    """Create a customer account. Never reveals whether the email is already registered."""

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        existing = get_user_model().objects.filter(email__iexact=data["email"]).first()
        if existing:
            transaction.on_commit(lambda: emails.already_registered(existing.email))
        else:
            user = services.register(**data)
            transaction.on_commit(lambda: emails.verification(user))
        return Response({"detail": CHECK_EMAIL}, status=status.HTTP_201_CREATED)


class VerifyResponseSerializer(DetailSerializer):
    linked_bookings = serializers.IntegerField()


@extend_schema(tags=TAG, request=TokenSerializer, responses=VerifyResponseSerializer)
class VerifyEmailView(PublicAccountView):
    """Confirm the email from the link, then link earlier guest bookings made with it."""

    def post(self, request):
        serializer = TokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = read_verification_token(serializer.validated_data["token"])
        user = None
        if payload:
            user = get_user_model().objects.filter(pk=payload.get("uid"), is_active=True).first()
        if user is None or user.email != payload.get("email"):
            raise ValidationError(
                {"token": ["This link has expired. Sign in and ask for a new one."]}
            )
        linked = services.verify_email(user)
        return Response({"detail": "Your email is confirmed.", "linked_bookings": linked})


@extend_schema(tags=TAG, request=None, responses=DetailSerializer)
class ResendVerificationView(APIView):
    permission_classes = [IsCustomer]
    throttle_classes = [ClientScopedRateThrottle]
    throttle_scope = "account"

    def post(self, request):
        if services.profile_for(request.user).is_verified:
            return Response({"detail": "Your email is already confirmed."})
        emails.verification(request.user)
        return Response({"detail": "We've sent a new confirmation link."})


@extend_schema(tags=TAG, request=EmailSerializer, responses=DetailSerializer)
class PasswordResetView(PublicAccountView):
    def post(self, request):
        serializer = EmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = (
            get_user_model()
            .objects.filter(email__iexact=serializer.validated_data["email"], is_active=True)
            .first()
        )
        if user and user.has_usable_password():
            emails.password_reset(user)
        return Response({"detail": RESET_SENT})


@extend_schema(tags=TAG, request=PasswordResetConfirmSerializer, responses=DetailSerializer)
class PasswordResetConfirmView(PublicAccountView):
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            pk = force_str(urlsafe_base64_decode(data["uid"]))
            user = get_user_model().objects.get(pk=pk, is_active=True)
        except Exception:  # noqa: BLE001 - any bad uid is the same expired link
            user = None
        if user is None or not default_token_generator.check_token(user, data["token"]):
            raise ValidationError({"token": ["This reset link has expired. Ask for a new one."]})
        check_password(data["new_password"], user, "new_password")
        user.set_password(data["new_password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Your password has been changed. You can sign in now."})


@extend_schema(tags=TAG, request=CustomerLoginSerializer, responses=CustomerLoginResponseSerializer)
class CustomerLoginView(APIView):
    """Customer sign-in. Staff accounts are sent to the dashboard sign-in."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = CustomerLoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        if role_of(user) != "customer":
            raise PermissionDenied("Staff sign in through the dashboard.")
        return Response({**issue_tokens(user), "user": CustomerMeSerializer(user).data})


class MeView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(tags=TAG, responses=CustomerMeSerializer)
    def get(self, request):
        return Response(CustomerMeSerializer(request.user).data)

    @extend_schema(tags=TAG, request=CustomerMeSerializer, responses=CustomerMeSerializer)
    def patch(self, request):
        serializer = CustomerMeSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(CustomerMeSerializer(request.user).data)

    @extend_schema(tags=TAG, request=DeleteAccountSerializer, responses={204: None})
    def delete(self, request):
        serializer = DeleteAccountSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        services.delete_account(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=TAG, request=CustomerPasswordChangeSerializer, responses={204: None})
class PasswordChangeView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        serializer = CustomerPasswordChangeSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        return Response(status=status.HTTP_204_NO_CONTENT)


# Bookings ----------------------------------------------------------------------------


def own_booking(request, reference) -> Enquiry:
    """The signed-in customer's booking, or 404 (never 403, so references can't be probed)."""
    return get_object_or_404(
        Enquiry.objects.select_related("service", "assigned_to"),
        reference=reference,
        customer=request.user,
    )


@extend_schema(tags=TAG, responses=BookingSerializer(many=True))
class BookingListView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        qs = (
            Enquiry.objects.filter(customer=request.user)
            .exclude(status="spam")
            .select_related("service", "assigned_to")
        )
        return Response(BookingSerializer(qs, many=True, context={"request": request}).data)


@extend_schema(tags=TAG, responses=BookingDetailSerializer)
class BookingDetailView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request, reference):
        booking = own_booking(request, reference)
        return Response(BookingDetailSerializer(booking, context={"request": request}).data)


class BookingMessagesView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(tags=TAG, responses=MessageSerializer(many=True))
    def get(self, request, reference):
        booking = own_booking(request, reference)
        qs = booking.messages.filter(is_internal=False).select_related("author", "enquiry")
        ctx = {"request": request, "viewer_is_customer": True}
        return Response(MessageSerializer(qs, many=True, context=ctx).data)

    @extend_schema(tags=TAG, request=MessageSerializer, responses={201: MessageSerializer})
    def post(self, request, reference):
        booking = own_booking(request, reference)
        serializer = MessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = EnquiryMessage.objects.create(
            enquiry=booking, author=request.user, from_customer=True,
            body=serializer.validated_data["body"].strip(),
        )  # fmt: skip
        transaction.on_commit(lambda: emails.message_to_staff(message))
        ctx = {"request": request, "viewer_is_customer": True}
        return Response(MessageSerializer(message, context=ctx).data, status=201)


@extend_schema(tags=TAG, request=QuoteResponseSerializer, responses=BookingDetailSerializer)
class QuoteResponseView(APIView):
    """Accept or decline a quote. Accepting confirms the booking."""

    permission_classes = [IsCustomer]

    def post(self, request, reference, quote_id):
        booking = own_booking(request, reference)
        quote = get_object_or_404(Quote, pk=quote_id, enquiry=booking)
        serializer = QuoteResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if quote.status != Quote.Status.SENT:
            raise ValidationError({"non_field_errors": ["This quote has already been answered."]})
        if quote.is_expired:
            raise ValidationError(
                {"non_field_errors": ["This quote has expired. Message us for an updated one."]}
            )
        accept = serializer.validated_data["decision"] == "accept"
        with transaction.atomic():
            quote.status = Quote.Status.ACCEPTED if accept else Quote.Status.DECLINED
            quote.responded_at = timezone.now()
            quote.customer_note = serializer.validated_data["note"]
            quote.save()
            if accept:
                booking.status = Enquiry.Status.BOOKED
                booking.save(update_fields=["status", "updated_at"])
                booking.quotes.filter(status=Quote.Status.SENT).update(
                    status=Quote.Status.WITHDRAWN
                )
            log(
                request.user, "updated", booking, note=f"Quote {quote.get_status_display().lower()}"
            )
        transaction.on_commit(lambda: emails.quote_answered(quote))
        return Response(BookingDetailSerializer(booking, context={"request": request}).data)


class FileUploadSerializer(serializers.Serializer):
    file = serializers.FileField(required=False)
    key = serializers.CharField(required=False)
    original_name = serializers.CharField(max_length=255, required=False)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class BookingFilesView(APIView):
    """Private reference files (briefs, mood boards, scripts) on a booking."""

    permission_classes = [IsCustomer]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    @extend_schema(tags=TAG, responses=ReferenceFileSerializer(many=True))
    def get(self, request, reference):
        booking = own_booking(request, reference)
        files = booking.reference_files.all()
        return Response(
            ReferenceFileSerializer(files, many=True, context={"request": request}).data
        )

    @extend_schema(tags=TAG, request=FileUploadSerializer, responses={201: ReferenceFileSerializer})
    def post(self, request, reference):
        booking = own_booking(request, reference)
        serializer = FileUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if booking.reference_files.count() >= 20:
            raise ValidationError({"file": ["A booking can hold up to 20 files."]})
        ref = ReferenceFile(enquiry=booking, uploaded_by=request.user, note=data["note"])
        upload = data.get("file")
        if upload:
            kind = "image" if upload.content_type.startswith("image/") else "document"
            uploads.check(kind, upload.name, upload.content_type, upload.size)
            ref.file.save(upload.name, upload, save=False)
            ref.original_name, ref.size, ref.mime_type = (
                upload.name[:255],
                upload.size,
                upload.content_type,
            )
        else:
            key = data.get("key", "")
            meta = (
                uploads.head(key) if uploads.uses_bucket() and key.startswith("private/") else None
            )
            if meta is None:
                raise ValidationError({"file": ["Choose a file to upload."]})
            kind = "image" if meta["content_type"].startswith("image/") else "document"
            name = data.get("original_name") or key.rsplit("/", 1)[-1]
            uploads.check(kind, name, meta["content_type"], meta["size"])
            ref.file.name = key
            ref.original_name, ref.size, ref.mime_type = (
                name[:255],
                meta["size"],
                meta["content_type"],
            )
        ref.save()
        return Response(ReferenceFileSerializer(ref, context={"request": request}).data, status=201)


@extend_schema(tags=TAG, responses={204: None})
class BookingFileDeleteView(APIView):
    permission_classes = [IsCustomer]

    def delete(self, request, reference, file_id):
        booking = own_booking(request, reference)
        ref = get_object_or_404(
            ReferenceFile, pk=file_id, enquiry=booking, uploaded_by=request.user
        )
        ref.file.delete(save=False)
        ref.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BookingReviewView(APIView):
    """Leave a review once the project is complete. It waits for a Publisher's approval."""

    permission_classes = [IsCustomer]

    @extend_schema(tags=TAG, request=ReviewSerializer, responses={201: ReviewSerializer})
    def post(self, request, reference):
        from apps.clients.models import Testimonial

        booking = own_booking(request, reference)
        if booking.status != Enquiry.Status.COMPLETED:
            raise ValidationError(
                {"non_field_errors": ["You can leave a review once the project is complete."]}
            )
        if Testimonial.objects.filter(enquiry=booking).exists():
            raise ValidationError({"non_field_errors": ["You've already reviewed this project."]})
        serializer = ReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        review = Testimonial.objects.create(
            quote=data["quote"].strip(),
            author_name=request.user.name or booking.name,
            author_role=data["author_role"],
            company=data["company"] or services.profile_for(request.user).organisation,
            enquiry=booking,
            submitted_by=request.user,
            status="in_review",
            is_demo=False,
        )
        log(request.user, "submitted", review, note="Customer review")
        return Response({**data, "status": review.status}, status=201)
