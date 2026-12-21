from django.conf import settings
from django.db import models

from apps.common.models import Publishable, TimeStamped


class Client(TimeStamped):
    name = models.CharField(max_length=150)
    logo = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    website = models.URLField(blank=True)
    sector = models.CharField(max_length=100, blank=True)
    show_logo = models.BooleanField(default=True, help_text="Show in the clients strip.")
    order = models.PositiveIntegerField(default=0)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class Testimonial(Publishable):
    quote = models.TextField(max_length=1200)
    author_name = models.CharField(max_length=120)
    author_role = models.CharField(max_length=120, blank=True)
    company = models.CharField(max_length=150, blank=True)
    client = models.ForeignKey(
        Client, null=True, blank=True, on_delete=models.SET_NULL, related_name="testimonials"
    )
    project = models.ForeignKey(
        "portfolio.Project",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="testimonials",
    )
    photo = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    is_featured = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="Set when a customer wrote it from their account.",
    )
    enquiry = models.ForeignKey(
        "enquiries.Enquiry", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["order", "-created_at"]

    def __str__(self):
        return f"{self.author_name}: {self.quote[:40]}"

    def go_live_errors(self):
        errors = []
        if not self.quote.strip():
            errors.append("Add the quote.")
        if not self.author_name.strip():
            errors.append("Add who said it.")
        return errors
