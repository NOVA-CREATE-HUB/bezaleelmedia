from django.db import models

from apps.common.models import Publishable, SEOFields, Sluggable


class Service(Sluggable, Publishable, SEOFields):
    title = models.CharField(max_length=120)
    summary = models.CharField(max_length=300, blank=True)
    cover = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    body = models.JSONField(default=list, blank=True)
    order = models.PositiveIntegerField(default=0)
    is_featured = models.BooleanField(default=False)
    featured_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "title"]

    def __str__(self):
        return self.title

    def go_live_errors(self):
        errors = []
        if not self.cover_id:
            errors.append("Add a cover image.")
        if not self.summary.strip():
            errors.append("Write a short summary.")
        return errors
