"""Public enquiry form: validation with the exact messages the site shows."""

import re

from django.utils import timezone
from rest_framework import serializers

from apps.common.refs import ServiceRefSerializer
from apps.services.models import Service

from .models import BudgetRange, Enquiry

PHONE_MSG = "Enter a Ghana phone number like 0241234567 or +233241234567."
SERVICE_MSG = "Please choose the service you're interested in."
BUDGET_MSG = "Please choose a budget range."
DATE_MSG = "Preferred date can't be in the past."
DESCRIPTION_MSG = "Tell us a bit more about the project (at least 20 characters)."
CONSENT_MSG = "Please agree so we can contact you about your enquiry."


def normalise_ghana_phone(value: str) -> str:
    digits = re.sub(r"[\s\-()]", "", value or "")
    if re.fullmatch(r"0\d{9}", digits) or re.fullmatch(r"\+233\d{9}", digits):
        return digits
    raise serializers.ValidationError(PHONE_MSG)


class EnquiryCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=Enquiry.Kind.choices, default=Enquiry.Kind.BOOKING)
    name = serializers.CharField(
        max_length=120, error_messages={"blank": "Please tell us your name."}
    )
    email = serializers.EmailField(
        error_messages={
            "invalid": "Enter a valid email address.",
            "blank": "Please give an email address.",
        }
    )
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    service = serializers.SlugField(required=False, allow_blank=True, allow_null=True)
    preferred_date = serializers.DateField(required=False, allow_null=True)
    location = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    budget = serializers.IntegerField(required=False, allow_null=True)
    description = serializers.CharField(max_length=3000, error_messages={"blank": DESCRIPTION_MSG})
    consent = serializers.BooleanField(default=False)
    website = serializers.CharField(required=False, allow_blank=True, default="")  # honeypot

    def validate_phone(self, value):
        return normalise_ghana_phone(value) if value.strip() else ""

    def validate_preferred_date(self, value):
        if value and value < timezone.localdate():
            raise serializers.ValidationError(DATE_MSG)
        return value

    def validate_description(self, value):
        value = value.strip()
        if len(value) < 20:
            raise serializers.ValidationError(DESCRIPTION_MSG)
        return value

    def validate_consent(self, value):
        if value is not True:
            raise serializers.ValidationError(CONSENT_MSG)
        return value

    def validate(self, attrs):
        errors = {}
        slug = attrs.get("service")
        service = Service.objects.published().filter(slug=slug).first() if slug else None
        if slug and service is None:
            errors["service"] = [SERVICE_MSG]
        budget_id = attrs.get("budget")
        budget = None
        if budget_id:
            budget = (
                BudgetRange.objects.select_related("range_set")
                .filter(pk=budget_id, is_active=True, range_set__is_active=True)
                .first()
            )
            if budget is None:
                errors["budget"] = [BUDGET_MSG]
        if attrs["kind"] == Enquiry.Kind.BOOKING:
            if not slug:
                errors["service"] = [SERVICE_MSG]
            if not budget_id:
                errors["budget"] = [BUDGET_MSG]
        if errors:
            raise serializers.ValidationError(errors)
        attrs["service"], attrs["budget"] = service, budget
        return attrs


class EnquiryCreatedSerializer(serializers.Serializer):
    reference = serializers.CharField()


class BudgetOptionSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    label = serializers.CharField()


class EnquiryOptionsSerializer(serializers.Serializer):
    services = ServiceRefSerializer(many=True)
    budget_ranges = BudgetOptionSerializer(many=True)
    budget_version = serializers.CharField(allow_blank=True)
    booking_intro = serializers.CharField(allow_blank=True)
