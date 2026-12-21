from django.utils import timezone

from apps.clients.models import Client, Testimonial
from apps.media_library.tests.helpers import make_image
from apps.portfolio.models import Project
from apps.services.models import Service


def service(title="Live Streaming", published=True, **kw):
    obj = Service.objects.create(
        title=title,
        summary=kw.pop("summary", "Multi-camera streams for conventions and launches."),
        cover=kw.pop("cover", None) or make_image(title=f"{title} cover"),
        status="published" if published else "draft",
        published_at=timezone.now() if published else None,
        **kw,
    )
    return obj


def project(title="Harvest Convention 2026", services=(), published=True, **kw):
    obj = Project.objects.create(
        title=title,
        summary=kw.pop("summary", "Four cameras, one live stream, 12,000 viewers."),
        cover=kw.pop("cover", None) or make_image(title=f"{title} cover"),
        client=kw.pop("client", None) or Client.objects.create(name="Grace Chapel (demo)"),
        status="published" if published else "draft",
        published_at=timezone.now() if published else None,
        **kw,
    )
    obj.services.set(services)
    return obj


def testimonial(project_obj=None, **kw):
    return Testimonial.objects.create(
        quote=kw.pop("quote", "They made our convention feel like a broadcast."),
        author_name=kw.pop("author_name", "Ama Mensah (demo)"),
        project=project_obj,
        status="published",
        published_at=timezone.now(),
        **kw,
    )
