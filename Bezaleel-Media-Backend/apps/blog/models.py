import math
import re

from django.conf import settings
from django.db import models

from apps.common.models import Publishable, SEOFields, Sluggable

WORDS_PER_MINUTE = 200
TAG = re.compile(r"<[^>]+>")


def words_in(blocks) -> int:
    """Count words across a block body (rich text, quotes, headings, captions)."""
    count = 0
    for block in blocks or []:
        value = block.get("value") if isinstance(block, dict) else None
        texts = []
        if isinstance(value, str):
            texts.append(value)
        elif isinstance(value, dict):
            texts.extend(v for v in value.values() if isinstance(v, str))
        for text in texts:
            count += len(TAG.sub(" ", text).split())
    return count


class Post(Sluggable, Publishable, SEOFields):
    """A journal article: behind-the-scenes stories, tips and studio news."""

    class Category(models.TextChoices):
        BEHIND_THE_SCENES = "behind_the_scenes", "Behind the scenes"
        GUIDES = "guides", "Guides and tips"
        NEWS = "news", "Studio news"
        CASE_STUDY = "case_study", "Case study"

    title = models.CharField(max_length=160)
    excerpt = models.CharField(max_length=300, blank=True)
    cover = models.ForeignKey(
        "media_library.MediaAsset", null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+",
    )  # fmt: skip
    body = models.JSONField(default=list, blank=True)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.NEWS)
    tags = models.CharField(max_length=200, blank=True, help_text="Comma-separated")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+",
    )  # fmt: skip
    author_name = models.CharField(
        max_length=120, blank=True, help_text="Shown on the post; defaults to the author's name"
    )
    services = models.ManyToManyField("services.Service", blank=True, related_name="posts")
    is_featured = models.BooleanField(default=False)
    reading_minutes = models.PositiveSmallIntegerField(default=1, editable=False)

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        self.reading_minutes = max(1, math.ceil(words_in(self.body) / WORDS_PER_MINUTE))
        super().save(*args, **kwargs)

    @property
    def byline(self) -> str:
        if self.author_name:
            return self.author_name
        return self.author.get_full_name() if self.author else "Bezaleel Media"

    @property
    def tag_list(self) -> list[str]:
        return [t.strip() for t in self.tags.split(",") if t.strip()]

    def go_live_errors(self):
        errors = []
        if not self.cover_id:
            errors.append("Add a cover image.")
        if not self.excerpt.strip():
            errors.append("Write a short excerpt for the journal list.")
        if not self.body:
            errors.append("Write the article body.")
        return errors
