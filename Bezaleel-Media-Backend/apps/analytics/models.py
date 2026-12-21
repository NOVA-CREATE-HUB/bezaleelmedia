"""First-party, cookie-free analytics.

No field here can hold an IP address, a name, an email or anything typed into a form.
A visitor is a hash of IP + browser + a salt that changes every day and is then thrown
away, so nobody can be followed from one day to the next or identified.
"""

from django.db import models


class Channel(models.TextChoices):
    DIRECT = "direct", "Direct"
    SEARCH = "search", "Search"
    SOCIAL = "social", "Social"
    EMAIL = "email", "Email"
    PAID = "paid", "Paid"
    REFERRAL = "referral", "Referral"


class Device(models.TextChoices):
    MOBILE = "mobile", "Mobile"
    TABLET = "tablet", "Tablet"
    DESKTOP = "desktop", "Desktop"


class DailySalt(models.Model):
    """Today's salt for visitor hashes. Older salts are deleted by purge_analytics."""

    date = models.DateField(primary_key=True)
    salt = models.CharField(max_length=64)

    def __str__(self):
        return str(self.date)


class Session(models.Model):
    """A visit: events from one visitor with no gap longer than 30 minutes."""

    id = models.CharField(max_length=32, primary_key=True)
    visitor = models.CharField(max_length=32, db_index=True)
    started_at = models.DateTimeField(db_index=True)
    last_seen_at = models.DateTimeField()
    landing_path = models.CharField(max_length=300, blank=True)
    referrer_domain = models.CharField(max_length=120, blank=True)
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.DIRECT)
    source = models.CharField(max_length=60, blank=True, help_text="e.g. instagram, google")
    utm_source = models.CharField(max_length=60, blank=True)
    utm_medium = models.CharField(max_length=60, blank=True)
    utm_campaign = models.CharField(max_length=100, blank=True)
    device = models.CharField(max_length=8, choices=Device.choices, default=Device.DESKTOP)
    browser = models.CharField(max_length=20, blank=True)
    country = models.CharField(max_length=2, blank=True)
    page_views = models.PositiveIntegerField(default=0)
    interactions = models.PositiveIntegerField(default=0)
    engaged_seconds = models.PositiveIntegerField(default=0)
    converted = models.BooleanField(default=False, help_text="An enquiry came from this visit.")
    is_demo = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["visitor", "last_seen_at"])]

    def __str__(self):
        return self.id

    @property
    def bounced(self) -> bool:
        return self.page_views <= 1 and self.interactions == 0 and self.engaged_seconds < 10


class Event(models.Model):
    class Type(models.TextChoices):
        PAGE_VIEW = "page_view", "Page view"
        ENGAGED_TIME = "engaged_time", "Engaged time"
        SCROLL_DEPTH = "scroll_depth", "Scroll depth"
        IMPRESSION = "impression", "Impression"
        CTA_CLICK = "cta_click", "Button click"
        NAV_CLICK = "nav_click", "Menu click"
        CARD_CLICK = "card_click", "Card click"
        FILTER_USED = "filter_used", "Filter used"
        OUTBOUND_CLICK = "outbound_click", "Outbound click"
        SHARE_CLICK = "share_click", "Share click"
        DOWNLOAD = "download", "Download"
        VIDEO_PLAY = "video_play", "Video play"
        VIDEO_PROGRESS = "video_progress", "Video progress"
        VIDEO_COMPLETE = "video_complete", "Video complete"
        GALLERY_OPEN = "gallery_open", "Gallery open"
        GALLERY_IMAGE_VIEW = "gallery_image_view", "Gallery image view"
        FORM_VIEW = "form_view", "Form view"
        FORM_START = "form_start", "Form start"
        FIELD_COMPLETED = "field_completed", "Field completed"
        FORM_ERROR = "form_error", "Form error"
        FORM_SUBMIT = "form_submit", "Form submit"
        FORM_ABANDON = "form_abandon", "Form abandon"
        ENQUIRY = "enquiry", "Enquiry received"
        ACCOUNT_SIGNUP = "account_signup", "Account sign-up"
        QUOTE_VIEWED = "quote_viewed", "Quote viewed"
        QUOTE_ACCEPTED = "quote_accepted", "Quote accepted"
        MESSAGE_SENT = "message_sent", "Message sent"
        REVIEW_SUBMITTED = "review_submitted", "Review submitted"

    type = models.CharField(max_length=20, choices=Type.choices)
    created_at = models.DateTimeField(db_index=True)
    session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name="events")
    visitor = models.CharField(max_length=32)
    path = models.CharField(max_length=300, blank=True)
    content_type = models.CharField(max_length=20, blank=True)
    object_id = models.PositiveIntegerField(null=True, blank=True)
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.DIRECT)
    source = models.CharField(max_length=60, blank=True)
    device = models.CharField(max_length=8, choices=Device.choices, default=Device.DESKTOP)
    country = models.CharField(max_length=2, blank=True)
    value = models.JSONField(default=dict, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        indexes = [
            models.Index(fields=["type", "created_at"]),
            models.Index(fields=["content_type", "object_id", "created_at"]),
        ]

    def __str__(self):
        return f"{self.type} {self.path}"


class EnquiryAttribution(models.Model):
    """Where an enquiry came from: first and last touch, landing page, work viewed."""

    enquiry = models.OneToOneField(
        "enquiries.Enquiry", on_delete=models.CASCADE, related_name="attribution"
    )
    session = models.ForeignKey(Session, null=True, blank=True, on_delete=models.SET_NULL)
    first_channel = models.CharField(max_length=10, choices=Channel.choices, blank=True)
    first_source = models.CharField(max_length=60, blank=True)
    first_campaign = models.CharField(max_length=100, blank=True)
    last_channel = models.CharField(max_length=10, choices=Channel.choices, blank=True)
    last_source = models.CharField(max_length=60, blank=True)
    last_campaign = models.CharField(max_length=100, blank=True)
    landing_path = models.CharField(max_length=300, blank=True)
    device = models.CharField(max_length=8, choices=Device.choices, blank=True)
    country = models.CharField(max_length=2, blank=True)
    pages_viewed = models.PositiveIntegerField(default=0)
    viewed = models.JSONField(
        default=list, blank=True, help_text="[{type, id}] seen before booking"
    )

    def __str__(self):
        return f"{self.enquiry_id}: {self.last_source or self.last_channel}"


class DailyStat(models.Model):
    """Daily rollups kept after raw events are purged (90 days)."""

    date = models.DateField()
    metric = models.CharField(max_length=40)
    dimension = models.CharField(max_length=80, blank=True)
    value = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["date", "metric", "dimension"], name="unique_daily_stat"
            )
        ]
        indexes = [models.Index(fields=["metric", "date"])]

    def __str__(self):
        return f"{self.date} {self.metric} {self.dimension} = {self.value}"
