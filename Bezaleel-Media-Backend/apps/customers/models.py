"""Customer accounts and everything a customer does around a booking."""

import os
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import TimeStamped


class CustomerProfile(TimeStamped):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="customer_profile"
    )
    phone = models.CharField(max_length=20, blank=True)
    organisation = models.CharField(max_length=150, blank=True)
    marketing_consent = models.BooleanField(default=False)
    email_verified_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return str(self.user)

    @property
    def is_verified(self) -> bool:
        return self.email_verified_at is not None


class EnquiryMessage(models.Model):
    """A message on a booking. Internal notes are staff-only and never reach the customer."""

    enquiry = models.ForeignKey(
        "enquiries.Enquiry", on_delete=models.CASCADE, related_name="messages"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    from_customer = models.BooleanField(default=False)
    body = models.TextField(max_length=4000)
    is_internal = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.enquiry.reference}: {self.body[:40]}"


def private_path(instance, filename):
    ext = os.path.splitext(filename)[1].lower()
    return f"private/{timezone.now():%Y/%m}/{uuid.uuid4().hex}{ext}"


class Quote(TimeStamped):
    class Status(models.TextChoices):
        SENT = "sent", "Sent"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"
        WITHDRAWN = "withdrawn", "Withdrawn"

    enquiry = models.ForeignKey(
        "enquiries.Enquiry", on_delete=models.CASCADE, related_name="quotes"
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="GHS")
    description = models.TextField(max_length=4000)
    document = models.FileField(upload_to=private_path, max_length=300, blank=True)
    valid_until = models.DateField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SENT)
    sent_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    responded_at = models.DateTimeField(null=True, blank=True)
    customer_note = models.TextField(max_length=1000, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.enquiry.reference} {self.currency} {self.amount:,.2f}"

    @property
    def is_expired(self) -> bool:
        return self.valid_until < timezone.localdate()


class ReferenceFile(models.Model):
    """A brief, mood board or script the customer shares on their booking (private)."""

    enquiry = models.ForeignKey(
        "enquiries.Enquiry", on_delete=models.CASCADE, related_name="reference_files"
    )
    file = models.FileField(upload_to=private_path, max_length=300)
    original_name = models.CharField(max_length=255)
    size = models.PositiveIntegerField(default=0)
    mime_type = models.CharField(max_length=100, blank=True)
    note = models.CharField(max_length=300, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.original_name
