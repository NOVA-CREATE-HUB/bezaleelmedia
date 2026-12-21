"""Book a Project and Contact submissions, and the versioned budget bands."""

from decimal import Decimal

from django.conf import settings
from django.db import models, transaction

from apps.common.models import TimeStamped


def money(amount: Decimal) -> str:
    return f"GH₵{amount:,.0f}"


class BudgetRangeSet(TimeStamped):
    """A version of the budget bands (a price list). Exactly one is active at a time.

    Enquiries keep a snapshot of the band and version they were made under, so
    changing prices never rewrites history.
    """

    name = models.CharField(max_length=80, help_text="For example 'Standard rates 2026'")
    currency = models.CharField(max_length=3, default="GHS")
    effective_from = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=False)

    class Meta:
        ordering = ["-is_active", "-effective_from", "-created_at"]

    def __str__(self):
        return self.name

    @transaction.atomic
    def activate(self):
        BudgetRangeSet.objects.exclude(pk=self.pk).filter(is_active=True).update(is_active=False)
        self.is_active = True
        self.save(update_fields=["is_active", "updated_at"])

    @classmethod
    def current(cls):
        return cls.objects.filter(is_active=True).first()


class BudgetRange(models.Model):
    range_set = models.ForeignKey(BudgetRangeSet, on_delete=models.CASCADE, related_name="ranges")
    label = models.CharField(max_length=80, blank=True, help_text="Leave blank to generate")
    min_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    max_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["order", "min_amount", "id"]

    def __str__(self):
        return self.label

    def save(self, *args, **kwargs):
        if not self.label.strip():
            self.label = self.auto_label()
        super().save(*args, **kwargs)

    def auto_label(self) -> str:
        lo, hi = self.min_amount, self.max_amount
        if lo is None and hi is not None:
            return f"Under {money(hi)}"
        if hi is None and lo is not None:
            return f"Over {money(lo)}"
        if lo is not None and hi is not None:
            return f"{money(lo)} – {hi:,.0f}"
        return "Not sure yet"


class Enquiry(TimeStamped):
    class Kind(models.TextChoices):
        BOOKING = "booking", "Book a project"
        CONTACT = "contact", "Contact"

    class Status(models.TextChoices):
        NEW = "new", "New"
        IN_PROGRESS = "in_progress", "In progress"
        QUOTED = "quoted", "Quoted"
        BOOKED = "booked", "Booked"
        COMPLETED = "completed", "Completed"
        CLOSED = "closed", "Closed"
        SPAM = "spam", "Spam"

    reference = models.CharField(max_length=20, unique=True, blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.BOOKING)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True)
    service = models.ForeignKey(
        "services.Service", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    preferred_date = models.DateField(null=True, blank=True)
    location = models.CharField(max_length=200, blank=True)
    budget = models.ForeignKey(
        BudgetRange, null=True, blank=True, on_delete=models.SET_NULL, related_name="enquiries"
    )
    budget_label = models.CharField(max_length=80, blank=True, help_text="Snapshot at submission")
    budget_version = models.CharField(max_length=80, blank=True, help_text="Snapshot at submission")
    description = models.TextField(max_length=3000)
    consent = models.BooleanField(default=False)

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="bookings",
        help_text="The customer account, if the enquiry belongs to one.",
    )
    status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.NEW, db_index=True
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assigned_enquiries",
    )
    internal_notes = models.TextField(blank=True)
    client_ip = models.GenericIPAddressField(
        null=True, blank=True, help_text="Abuse review only; never exported."
    )
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name_plural = "enquiries"
        indexes = [models.Index(fields=["kind", "-created_at"])]

    def __str__(self):
        return f"{self.reference} {self.name}".strip()

    def save(self, *args, **kwargs):
        if self.budget_id and not self.budget_label:
            self.budget_label = self.budget.label
            self.budget_version = self.budget.range_set.name
        super().save(*args, **kwargs)
        if not self.reference:
            self.reference = f"BZL-{self.created_at.year}-{self.pk:04d}"
            type(self).objects.filter(pk=self.pk).update(reference=self.reference)
