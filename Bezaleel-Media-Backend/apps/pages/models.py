from django.core.exceptions import ValidationError
from django.db import models

from apps.common.models import Publishable, SEOFields

# Routes the frontend owns; a CMS page can't take them over.
RESERVED_PATHS = {
    "/",
    "/portfolio/",
    "/work/",
    "/services/",
    "/showreel/",
    "/clients/",
    "/journal/",
    "/book/",
    "/contact/",
    "/account/",
    "/dashboard/",
    "/preview/",
}


def normalise_path(path: str) -> str:
    """'about' / '/about' / '/about/' -> '/about/'."""
    parts = [p for p in (path or "").strip().split("/") if p]
    return "/" + "/".join(parts) + "/" if parts else "/"


def href_for(path: str) -> str:
    """Frontend routes have no trailing slash: '/about/' -> '/about'."""
    return path.rstrip("/") or "/"


class Page(Publishable, SEOFields):
    """A CMS page addressed by its path, such as About."""

    title = models.CharField(max_length=160)
    path = models.CharField(max_length=200, unique=True, help_text="For example /about/")
    intro = models.TextField(max_length=600, blank=True)
    body = models.JSONField(default=list, blank=True)
    show_in_menus = models.BooleanField(default=True)

    class Meta:
        ordering = ["path"]

    def __str__(self):
        return self.title

    def clean(self):
        self.path = normalise_path(self.path)
        if self.path in RESERVED_PATHS or self.path.startswith(("/dashboard/", "/account/")):
            raise ValidationError({"path": "This address is used by the website. Choose another."})

    def save(self, *args, **kwargs):
        self.path = normalise_path(self.path)
        super().save(*args, **kwargs)

    @property
    def href(self) -> str:
        return href_for(self.path)

    def go_live_errors(self):
        errors = []
        if not self.title.strip():
            errors.append("Add a title.")
        if not self.body:
            errors.append("Add some content to the page body.")
        return errors
