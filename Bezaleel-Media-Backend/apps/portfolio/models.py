from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.common.models import Publishable, SEOFields, Sluggable


class Project(Sluggable, Publishable, SEOFields):
    """A case study."""

    class Medium(models.TextChoices):
        PHOTO = "photo", "Photo"
        VIDEO = "video", "Video"
        MIXED = "mixed", "Photo and video"

    title = models.CharField(max_length=160)
    client = models.ForeignKey(
        "clients.Client", null=True, blank=True, on_delete=models.SET_NULL, related_name="projects"
    )
    client_name_override = models.CharField(
        max_length=150, blank=True, help_text="Shown instead of the client's name, if set."
    )
    services = models.ManyToManyField("services.Service", blank=True, related_name="projects")
    medium = models.CharField(max_length=10, choices=Medium.choices, default=Medium.MIXED)
    year = models.PositiveIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1990), MaxValueValidator(2100)]
    )
    location = models.CharField(max_length=150, blank=True)
    summary = models.TextField(max_length=600, blank=True)
    cover = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    body = models.JSONField(default=list, blank=True)
    credits = models.JSONField(default=list, blank=True)
    is_featured = models.BooleanField(default=False)
    featured_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title

    @property
    def client_name(self) -> str:
        return self.client_name_override or (self.client.name if self.client_id else "")

    def go_live_errors(self):
        errors = []
        if not self.cover_id:
            errors.append("Add a cover image.")
        elif not self.cover.is_decorative and not self.cover.alt_text.strip():
            errors.append("Add alt text to the cover image.")
        if not self.summary.strip():
            errors.append("Write a short summary.")
        if self.pk and not self.services.exists():
            errors.append("Choose at least one service.")
        return errors


class ProjectImage(models.Model):
    """One gallery image of a project."""

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="images")
    asset = models.ForeignKey(
        "media_library.MediaAsset", on_delete=models.CASCADE, related_name="project_images"
    )
    caption = models.CharField(max_length=300, blank=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.project} image {self.order + 1}"


class ProjectVideo(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="videos")
    video = models.ForeignKey(
        "media_library.Video", on_delete=models.CASCADE, related_name="project_videos"
    )
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.project} video {self.order + 1}"
