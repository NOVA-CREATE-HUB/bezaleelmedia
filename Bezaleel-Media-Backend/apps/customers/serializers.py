from django.contrib.auth import authenticate, get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.common.roles import role_of
from apps.enquiries.models import Enquiry
from apps.enquiries.serializers import normalise_ghana_phone

from .models import EnquiryMessage, Quote, ReferenceFile
from .services import profile_for

TIMELINE = [
    ("new", "Received"),
    ("in_progress", "In progress"),
    ("quoted", "Quoted"),
    ("booked", "Booked"),
    ("completed", "Completed"),
]


def check_password(password, user=None, field="password"):
    try:
        password_validation.validate_password(password, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({field: exc.messages}) from exc


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    organisation = serializers.CharField(
        max_length=150, required=False, allow_blank=True, default=""
    )
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    marketing_consent = serializers.BooleanField(required=False, default=False)

    def validate_email(self, value):
        return value.strip().lower()

    def validate_phone(self, value):
        return normalise_ghana_phone(value) if value.strip() else ""

    def validate(self, attrs):
        check_password(
            attrs["password"], get_user_model()(email=attrs["email"], name=attrs["name"])
        )
        return attrs


class DetailSerializer(serializers.Serializer):
    detail = serializers.CharField()


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField()


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)


class CustomerLoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = authenticate(
            self.context.get("request"),
            email=attrs["email"].strip().lower(),
            password=attrs["password"],
        )
        if user is None or not user.is_active:
            raise serializers.ValidationError(
                {"non_field_errors": ["Email or password is incorrect."]}
            )
        attrs["user"] = user
        return attrs


class CustomerMeSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField(read_only=True)
    role = serializers.CharField(read_only=True)
    phone = serializers.CharField(max_length=30, allow_blank=True, required=False)
    organisation = serializers.CharField(max_length=150, allow_blank=True, required=False)
    marketing_consent = serializers.BooleanField(required=False)
    email_verified = serializers.BooleanField(read_only=True)

    def to_representation(self, user):
        profile = profile_for(user)
        return {
            "id": user.pk,
            "name": user.name,
            "email": user.email,
            "role": role_of(user),
            "phone": profile.phone,
            "organisation": profile.organisation,
            "marketing_consent": profile.marketing_consent,
            "email_verified": profile.is_verified,
        }

    def validate_phone(self, value):
        return normalise_ghana_phone(value) if value.strip() else ""

    def update(self, user, data):
        profile = profile_for(user)
        if "name" in data:
            user.name = data["name"]
            user.save(update_fields=["name"])
        for key in ("phone", "organisation", "marketing_consent"):
            if key in data:
                setattr(profile, key, data[key])
        profile.save()
        return user


class CustomerLoginResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = CustomerMeSerializer()


class CustomerPasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Your current password is incorrect.")
        return value

    def validate(self, attrs):
        check_password(attrs["new_password"], self.context["request"].user, "new_password")
        return attrs


class DeleteAccountSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Your password is incorrect.")
        return value


# Bookings --------------------------------------------------------------------------


class TimelineStepSerializer(serializers.Serializer):
    status = serializers.CharField()
    label = serializers.CharField()
    reached = serializers.BooleanField()
    current = serializers.BooleanField()


def timeline(status: str) -> list[dict]:
    keys = [k for k, _ in TIMELINE]
    index = keys.index(status) if status in keys else -1
    if status in ("closed", "spam"):
        index = -1
    return [
        {"status": k, "label": label, "reached": i <= index, "current": i == index}
        for i, (k, label) in enumerate(TIMELINE)
    ]


class MessageSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = EnquiryMessage
        fields = ["id", "body", "from_customer", "author_name", "created_at"]
        read_only_fields = ["id", "from_customer", "author_name", "created_at"]

    def get_author_name(self, obj) -> str:
        if obj.from_customer:
            return "You" if self.context.get("viewer_is_customer") else obj.enquiry.name
        return obj.author.get_short_name() if obj.author else "Bezaleel Media"


class QuoteSerializer(serializers.ModelSerializer):
    document_url = serializers.SerializerMethodField()
    is_expired = serializers.BooleanField(read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Quote
        fields = [
            "id",
            "amount",
            "currency",
            "description",
            "document_url",
            "valid_until",
            "status",
            "status_label",
            "is_expired",
            "customer_note",
            "responded_at",
            "created_at",
        ]

    def get_document_url(self, obj) -> str:
        if not obj.document:
            return ""
        request = self.context.get("request")
        url = obj.document.url
        return request.build_absolute_uri(url) if request and url.startswith("/") else url


class QuoteResponseSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["accept", "decline"])
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class ReferenceFileSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ReferenceFile
        fields = ["id", "original_name", "size", "mime_type", "note", "url", "created_at"]

    def get_url(self, obj) -> str:
        request = self.context.get("request")
        url = obj.file.url
        return request.build_absolute_uri(url) if request and url.startswith("/") else url


class ReviewSerializer(serializers.Serializer):
    quote = serializers.CharField(max_length=1200, min_length=20)
    author_role = serializers.CharField(
        max_length=120, required=False, allow_blank=True, default=""
    )
    company = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    consent_to_publish = serializers.BooleanField()
    status = serializers.CharField(read_only=True)

    def validate_consent_to_publish(self, value):
        if not value:
            raise serializers.ValidationError(
                "Please agree so we can show your review on our site."
            )
        return value


class BookingSerializer(serializers.ModelSerializer):
    service = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    contact_name = serializers.SerializerMethodField()

    class Meta:
        model = Enquiry
        fields = [
            "reference",
            "kind",
            "kind_label",
            "service",
            "status",
            "status_label",
            "preferred_date",
            "location",
            "budget_label",
            "created_at",
            "updated_at",
            "contact_name",
        ]

    def get_service(self, obj) -> dict | None:
        return {"slug": obj.service.slug, "title": obj.service.title} if obj.service else None

    def get_contact_name(self, obj) -> str:
        return obj.assigned_to.get_full_name() if obj.assigned_to else ""


class BookingDetailSerializer(BookingSerializer):
    timeline = serializers.SerializerMethodField()
    messages = serializers.SerializerMethodField()
    quotes = serializers.SerializerMethodField()
    files = serializers.SerializerMethodField()
    review = serializers.SerializerMethodField()
    can_review = serializers.SerializerMethodField()

    class Meta(BookingSerializer.Meta):
        fields = [
            *BookingSerializer.Meta.fields,
            "description",
            "timeline",
            "messages",
            "quotes",
            "files",
            "review",
            "can_review",
        ]

    def get_timeline(self, obj) -> TimelineStepSerializer(many=True):  # type: ignore[valid-type]
        return timeline(obj.status)

    def get_messages(self, obj) -> MessageSerializer(many=True):  # type: ignore[valid-type]
        qs = obj.messages.filter(is_internal=False).select_related("author", "enquiry")
        return MessageSerializer(
            qs, many=True, context={**self.context, "viewer_is_customer": True}
        ).data

    def get_quotes(self, obj) -> QuoteSerializer(many=True):  # type: ignore[valid-type]
        return QuoteSerializer(
            obj.quotes.exclude(status="withdrawn"), many=True, context=self.context
        ).data

    def get_files(self, obj) -> ReferenceFileSerializer(many=True):  # type: ignore[valid-type]
        return ReferenceFileSerializer(
            obj.reference_files.all(), many=True, context=self.context
        ).data

    def get_review(self, obj) -> ReviewSerializer(allow_null=True):  # type: ignore[valid-type]
        from apps.clients.models import Testimonial

        t = Testimonial.objects.filter(enquiry=obj).first()
        if t is None:
            return None
        return {
            "quote": t.quote,
            "author_role": t.author_role,
            "company": t.company,
            "consent_to_publish": True,
            "status": t.status,
        }

    def get_can_review(self, obj) -> bool:
        from apps.clients.models import Testimonial

        return obj.status == "completed" and not Testimonial.objects.filter(enquiry=obj).exists()
