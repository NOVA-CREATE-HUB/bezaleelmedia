"""Reusable media: images, documents, hero video files, and embedded videos."""

import re

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.text import slugify

from apps.common.models import TimeStamped

ALT_REQUIRED = "Alt text is required so screen-reader users understand the image."


class Collection(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:90] or "collection"
        super().save(*args, **kwargs)


class MediaAsset(TimeStamped):
    class Kind(models.TextChoices):
        IMAGE = "image", "Image"
        DOCUMENT = "document", "Document"
        VIDEO = "video", "Video file"

    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.IMAGE)
    file = models.FileField(max_length=300)
    title = models.CharField(max_length=200, blank=True)
    alt_text = models.CharField(max_length=300, blank=True)
    is_decorative = models.BooleanField(
        default=False, help_text="Purely decorative images get empty alt text."
    )
    caption = models.CharField(max_length=300, blank=True)
    credit = models.CharField(max_length=150, blank=True)
    licence = models.CharField(max_length=150, blank=True)
    collection = models.ForeignKey(
        Collection, null=True, blank=True, on_delete=models.SET_NULL, related_name="assets"
    )
    tags = models.CharField(max_length=300, blank=True, help_text="Comma-separated")
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    focal_x = models.FloatField(null=True, blank=True)
    focal_y = models.FloatField(null=True, blank=True)
    renditions = models.JSONField(default=dict, blank=True)
    placeholder = models.TextField(blank=True)
    file_size = models.PositiveIntegerField(default=0)
    mime_type = models.CharField(max_length=100, blank=True)
    is_demo = models.BooleanField(default=False)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["kind", "-created_at"])]

    def __str__(self):
        return self.title or self.file.name.rsplit("/", 1)[-1]

    def clean(self):
        if self.kind == self.Kind.IMAGE and not self.is_decorative and not self.alt_text.strip():
            raise ValidationError({"alt_text": ALT_REQUIRED})

    @property
    def tag_list(self) -> list[str]:
        return [t.strip() for t in self.tags.split(",") if t.strip()]


YOUTUBE = re.compile(
    r"(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})"
)
VIMEO = re.compile(r"vimeo\.com/(?:video/)?(\d+)")


def parse_video_url(url: str) -> tuple[str, str] | None:
    """(provider, embed_url) for YouTube or Vimeo links, else None."""
    if m := YOUTUBE.search(url or ""):
        return "youtube", f"https://www.youtube-nocookie.com/embed/{m.group(1)}"
    if m := VIMEO.search(url or ""):
        return "vimeo", f"https://player.vimeo.com/video/{m.group(1)}"
    return None


class Video(TimeStamped):
    """An embedded (YouTube/Vimeo) or uploaded video, reused by the showreel and projects."""

    class Provider(models.TextChoices):
        YOUTUBE = "youtube", "YouTube"
        VIMEO = "vimeo", "Vimeo"
        FILE = "file", "Uploaded file"

    title = models.CharField(max_length=200)
    provider = models.CharField(max_length=10, choices=Provider.choices, blank=True)
    url = models.URLField(max_length=500, blank=True)
    embed_url = models.URLField(max_length=500, blank=True)
    file = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    poster = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)
    is_showreel = models.BooleanField(default=False)
    showreel_order = models.PositiveIntegerField(default=0)
    is_main_showreel = models.BooleanField(default=False)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["showreel_order", "-created_at"]

    def __str__(self):
        return self.title

    def clean(self):
        if self.file_id:
            self.provider = self.Provider.FILE
            self.embed_url = ""
            return
        parsed = parse_video_url(self.url)
        if not parsed:
            raise ValidationError(
                {"url": "Paste a YouTube or Vimeo link, or choose an uploaded video file."}
            )
        self.provider, self.embed_url = parsed

    def save(self, *args, **kwargs):
        if self.is_main_showreel:
            self.is_showreel = True
        super().save(*args, **kwargs)
        if self.is_main_showreel:
            Video.objects.exclude(pk=self.pk).filter(is_main_showreel=True).update(
                is_main_showreel=False
            )
