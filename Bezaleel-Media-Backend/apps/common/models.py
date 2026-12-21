"""Shared building blocks: mixins, the site-wide singletons and the activity log."""

from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class PublishableQuerySet(models.QuerySet):
    def published(self):
        return self.filter(status=Publishable.Status.PUBLISHED, published_at__lte=timezone.now())


class Publishable(TimeStamped):
    """Content that moves through draft -> in review -> published."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        IN_REVIEW = "in_review", "In review"
        PUBLISHED = "published", "Published"

    status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.DRAFT, db_index=True
    )
    published_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(
        default=False, help_text="Demonstration content, labelled as such on the site."
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    objects = PublishableQuerySet.as_manager()

    class Meta:
        abstract = True

    def go_live_errors(self) -> list[str]:
        """Plain-language reasons this item can't be published yet. Override per model."""
        return []


class SEOFields(models.Model):
    seo_title = models.CharField(max_length=70, blank=True)
    seo_description = models.CharField(max_length=160, blank=True)
    share_image = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        abstract = True


class Sluggable(models.Model):
    """Fills `slug` from `title` on save when blank, keeping it unique."""

    slug = models.SlugField(max_length=140, unique=True, blank=True)

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title)[:120] or "item"
            slug, n = base, 2
            while type(self).objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.slug = slug
        super().save(*args, **kwargs)


class SiteSettings(TimeStamped):
    """Site-wide settings (a single row). Also holds the global role permissions."""

    site_name = models.CharField(max_length=120, default="Bezaleel Media Production")
    tagline = models.CharField(max_length=200, blank=True)
    logo = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    logo_dark = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    favicon = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    whatsapp_number = models.CharField(max_length=30, blank=True)
    address = models.CharField(max_length=300, blank=True)
    map_url = models.URLField(max_length=500, blank=True)
    instagram_url = models.URLField(blank=True)
    youtube_url = models.URLField(blank=True)
    facebook_url = models.URLField(blank=True)
    x_url = models.URLField(blank=True)
    tiktok_url = models.URLField(blank=True)
    linkedin_url = models.URLField(blank=True)
    vimeo_url = models.URLField(blank=True)
    default_seo_title = models.CharField(max_length=70, blank=True)
    default_seo_description = models.CharField(max_length=160, blank=True)
    default_share_image = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    booking_intro = models.TextField(blank=True)
    enquiry_notification_emails = models.CharField(
        max_length=500, blank=True, help_text="Comma-separated staff addresses"
    )

    class Meta:
        verbose_name = "site settings"
        verbose_name_plural = "site settings"
        permissions = [
            ("publish_content", "Publish, unpublish and reject content; edit published items"),
            ("delete_content", "Delete content and media"),
            ("manage_settings", "Edit site settings and budget bands"),
            ("manage_home", "Edit the homepage"),
            ("manage_menus", "Edit menus"),
            ("manage_users", "Manage users and roles"),
            ("export_enquiries", "Export enquiries"),
            ("view_activity", "View the activity log"),
            ("export_analytics", "Export analytics"),
            ("manage_customers", "View customer accounts and moderate reviews"),
        ]

    def __str__(self):
        return self.site_name

    def save(self, *args, **kwargs):
        self.pk = 1
        if self._state.adding:
            existing = type(self).objects.filter(pk=1).values_list("created_at", flat=True).first()
            if existing is not None:  # a second instance overwrites the one row
                self._state.adding = False
                self.created_at = existing
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class ActivityLog(models.Model):
    """Who did what, and when. Written explicitly by views and workflow functions."""

    class Action(models.TextChoices):
        CREATED = "created", "Created"
        UPDATED = "updated", "Updated"
        SUBMITTED = "submitted", "Submitted for review"
        PUBLISHED = "published", "Published"
        UNPUBLISHED = "unpublished", "Unpublished"
        REJECTED = "rejected", "Sent back to draft"
        DELETED = "deleted", "Deleted"
        EXPORTED = "exported", "Exported"
        LOGGED_IN = "logged_in", "Logged in"
        UPLOADED = "uploaded", "Uploaded"
        PASSWORD_CHANGED = "password_changed", "Changed password"
        MESSAGED = "messaged", "Sent a message"
        QUOTED = "quoted", "Sent a quote"

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    action = models.CharField(max_length=20, choices=Action.choices, db_index=True)
    content_type = models.ForeignKey(
        ContentType, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    object_id = models.CharField(max_length=40, blank=True)
    object_label = models.CharField(max_length=200, blank=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.actor} {self.action} {self.object_label}".strip()


class Menu(models.Model):
    class Location(models.TextChoices):
        MAIN = "main", "Main menu"
        FOOTER = "footer", "Footer menu"

    location = models.CharField(max_length=20, choices=Location.choices, unique=True)
    name = models.CharField(max_length=80)

    def __str__(self):
        return self.name


class MenuItem(models.Model):
    """A link in a menu: to a CMS page or a URL. One level of nesting."""

    menu = models.ForeignKey(Menu, on_delete=models.CASCADE, related_name="items")
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.CASCADE, related_name="children"
    )
    label = models.CharField(max_length=60)
    page = models.ForeignKey(
        "pages.Page", null=True, blank=True, on_delete=models.CASCADE, related_name="menu_items"
    )
    url = models.CharField(max_length=500, blank=True)
    open_in_new_tab = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.label


class HomePage(TimeStamped, SEOFields):
    """The homepage's editable text and hero (a single row). Featured items are flags on content."""

    hero_heading = models.CharField(max_length=160, default="Stories told with light and motion")
    hero_subheading = models.CharField(max_length=300, blank=True)
    hero_video = models.ForeignKey(
        "media_library.Video", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    hero_poster = models.ForeignKey(
        "media_library.MediaAsset",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    hero_cta_label = models.CharField(max_length=40, blank=True)
    hero_cta_url = models.CharField(max_length=300, blank=True)
    hero_secondary_cta_label = models.CharField(max_length=40, blank=True)
    hero_secondary_cta_url = models.CharField(max_length=300, blank=True)
    services_heading = models.CharField(max_length=120, blank=True)
    services_intro = models.TextField(max_length=500, blank=True)
    work_heading = models.CharField(max_length=120, blank=True)
    work_intro = models.TextField(max_length=500, blank=True)
    clients_heading = models.CharField(max_length=120, blank=True)
    testimonials_heading = models.CharField(max_length=120, blank=True)
    journal_heading = models.CharField(max_length=120, blank=True)
    booking_cta_heading = models.CharField(max_length=120, blank=True)
    booking_cta_text = models.TextField(max_length=500, blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        verbose_name = "homepage"

    def __str__(self):
        return "Homepage"

    def save(self, *args, **kwargs):
        self.pk = 1
        if self._state.adding:
            existing = type(self).objects.filter(pk=1).values_list("created_at", flat=True).first()
            if existing is not None:  # a second instance overwrites the one row
                self._state.adding = False
                self.created_at = existing
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj
