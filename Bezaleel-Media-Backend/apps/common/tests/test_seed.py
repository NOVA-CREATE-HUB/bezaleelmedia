import pytest
from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.urls import reverse

from apps.blog.models import Post
from apps.clients.models import Testimonial
from apps.common.models import MenuItem
from apps.enquiries.models import BudgetRange
from apps.pages.models import Page
from apps.portfolio.models import Project
from apps.services.models import Service

pytestmark = pytest.mark.django_db

MODELS = [Service, Project, Testimonial, Page, Post, MenuItem, BudgetRange]


def counts():
    return {m.__name__: m.objects.count() for m in MODELS}


def test_seed_is_idempotent_and_flagged():
    call_command("seed_demo", verbosity=0)
    first = counts()
    call_command("seed_demo", verbosity=0)
    assert counts() == first
    assert first["Service"] == 8 and first["Project"] == 8
    assert not Project.objects.filter(is_demo=False).exists()
    assert all("(demo)" in t.author_name for t in Testimonial.objects.all())
    assert set(Project.objects.values_list("status", flat=True)) == {
        "published", "draft", "in_review",
    }  # fmt: skip


def test_seed_does_not_overwrite_admin_edits():
    from apps.common.models import SiteSettings

    s = SiteSettings.load()
    s.contact_email = "real@bezaleel.test"
    s.save()
    call_command("seed_demo", verbosity=0)
    assert SiteSettings.load().contact_email == "real@bezaleel.test"


def test_seeded_site_serves_public_pages(api_client):
    call_command("seed_demo", verbosity=0)
    home = api_client.get(reverse("home")).data
    assert len(home["featured_projects"]) == 4 and home["latest_posts"]
    assert api_client.get(reverse("projects-list")).data["count"] == 6
    assert api_client.get(reverse("posts-list")).data["count"] == 3
    assert api_client.get(reverse("pages"), {"path": "/about/"}).status_code == 200


def test_flush_demo_removes_demo_content():
    call_command("seed_demo", verbosity=0)
    call_command("seed_demo", flush_demo=True, verbosity=0)
    assert not Project.objects.exists() and not Post.objects.exists()


def test_create_e2e_users_all_roles(api_client):
    call_command("seed_demo", verbosity=0)
    call_command("create_e2e_users", verbosity=0)
    call_command("create_e2e_users", verbosity=0)
    User = get_user_model()
    assert User.objects.filter(email__endswith="@e2e.test").count() == 4
    for email in ("editor", "publisher", "admin"):
        r = api_client.post(
            reverse("dashboard-login"),
            {"email": f"{email}@e2e.test", "password": "Bezaleel-e2e-2026!"},
            format="json",
        )
        assert r.status_code == 200, r.data
    r = api_client.post(
        reverse("account-login"),
        {"email": "customer@e2e.test", "password": "Bezaleel-e2e-2026!"},
        format="json",
    )
    assert r.status_code == 200
    assert User.objects.get(email="customer@e2e.test").bookings.count() == 1


def test_test_logins_refused_outside_test_mode(settings):
    settings.E2E_MODE = False
    with pytest.raises(CommandError):
        call_command("create_e2e_users")
