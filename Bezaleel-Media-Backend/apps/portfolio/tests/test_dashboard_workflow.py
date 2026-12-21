import pytest

from apps.common.models import ActivityLog
from apps.media_library.tests.helpers import make_image
from apps.portfolio.models import Project

from .factories import project, service

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/projects/"


def test_create_is_always_draft(editor_client):
    s = service()
    res = editor_client.post(
        URL,
        {
            "title": "New shoot",
            "status": "published",
            "services": [s.pk],
            "seo": {"title": "Custom"},
        },
        format="json",
    )
    assert res.status_code == 201, res.data
    assert res.data["status"] == "draft"
    assert res.data["slug"] == "new-shoot"
    assert res.data["seo"]["title"] == "Custom"
    assert ActivityLog.objects.filter(action="created").exists()


def test_editor_cannot_publish(editor_client):
    p = project(published=False, services=[service()])
    res = editor_client.post(f"{URL}{p.pk}/publish/")
    assert res.status_code == 403
    assert res.data["detail"] == "Your role doesn't allow this action."


def test_full_workflow(editor_client, publisher_client):
    p = project(published=False, services=[service()])
    assert editor_client.post(f"{URL}{p.pk}/submit/").data["status"] == "in_review"
    rejected = publisher_client.post(f"{URL}{p.pk}/reject/", {"note": "Tighten the summary"})
    assert rejected.data["status"] == "draft"
    assert ActivityLog.objects.get(action="rejected").note == "Tighten the summary"
    published = publisher_client.post(f"{URL}{p.pk}/publish/")
    assert published.status_code == 200 and published.data["status"] == "published"
    again = publisher_client.post(f"{URL}{p.pk}/publish/")
    assert again.status_code == 400
    assert publisher_client.post(f"{URL}{p.pk}/unpublish/").data["status"] == "draft"


def test_go_live_validation_lists_missing_items(publisher_client):
    p = Project.objects.create(title="Bare")
    res = publisher_client.post(f"{URL}{p.pk}/publish/")
    assert res.status_code == 400
    assert res.data["non_field_errors"] == [
        "Add a cover image.",
        "Write a short summary.",
        "Choose at least one service.",
    ]


def test_editor_cannot_edit_published(editor_client, publisher_client):
    p = project(services=[service()])
    res = editor_client.patch(f"{URL}{p.pk}/", {"title": "Changed"}, format="json")
    assert res.status_code == 403
    assert "only be edited by a Publisher" in res.data["detail"]
    assert (
        publisher_client.patch(f"{URL}{p.pk}/", {"title": "Changed"}, format="json").status_code
        == 200
    )


def test_editor_cannot_delete(editor_client, publisher_client):
    p = project(published=False)
    assert editor_client.delete(f"{URL}{p.pk}/").status_code == 403
    assert publisher_client.delete(f"{URL}{p.pk}/").status_code == 204


def test_gallery_videos_and_blocks_are_saved(editor_client):
    img = make_image()
    res = editor_client.post(
        URL,
        {
            "title": "Gallery",
            "gallery": [{"asset": img.pk, "caption": "Crowd"}],
            "body": [
                {"type": "rich_text", "value": "<p>Hi<script>alert(1)</script></p>"},
                {"type": "image", "value": {"image": img.pk}},
            ],
            "credits": [{"role": "DOP", "name": "Kofi"}],
        },
        format="json",
    )
    assert res.status_code == 201, res.data
    assert res.data["gallery"] == [{"asset": img.pk, "caption": "Crowd"}]
    assert res.data["body"][0]["value"] == "<p>Hi</p>"
    assert res.data["body"][0]["id"]


def test_block_validation(editor_client):
    bad = editor_client.post(
        URL, {"title": "X", "body": [{"type": "carousel", "value": {}}]}, format="json"
    )
    assert bad.status_code == 400 and "unknown block type" in bad.data["body"][0]
    missing = editor_client.post(
        URL, {"title": "X", "body": [{"type": "image", "value": {"image": 9999}}]}, format="json"
    )
    assert missing.status_code == 400 and "no longer exist" in missing.data["body"][0]


def test_preview_link_shows_draft(editor_client, api_client):
    p = project(published=False)
    link = editor_client.post(f"{URL}{p.pk}/preview-link/").data
    assert link["url"].startswith("http") and "content_type=portfolio.project" in link["url"]
    res = api_client.get(
        "/api/v1/preview/", {"content_type": "portfolio.project", "token": link["token"]}
    )
    assert res.status_code == 200
    assert res.data["title"] == p.title and res.data["preview"]["status"] == "draft"
    wrong = api_client.get(
        "/api/v1/preview/", {"content_type": "services.service", "token": link["token"]}
    )
    assert wrong.status_code == 403
    bad = api_client.get("/api/v1/preview/", {"content_type": "portfolio.project", "token": "nope"})
    assert bad.status_code == 403 and "expired" in bad.data["detail"]


def test_publish_then_visible_then_unpublish_gone(publisher_client, api_client):
    p = project(published=False, services=[service()])
    assert api_client.get(f"/api/v1/projects/{p.slug}/").status_code == 404
    publisher_client.post(f"{URL}{p.pk}/publish/")
    assert api_client.get(f"/api/v1/projects/{p.slug}/").status_code == 200
    publisher_client.post(f"{URL}{p.pk}/unpublish/")
    assert api_client.get(f"/api/v1/projects/{p.slug}/").status_code == 404


def test_services_reorder_and_clients_crud(publisher_client):
    a, b = service("A"), service("B")
    assert (
        publisher_client.post(
            "/api/v1/dashboard/services/reorder/", {"ids": [b.pk, a.pk]}, format="json"
        ).status_code
        == 204
    )
    a.refresh_from_db()
    assert a.order == 1
    res = publisher_client.post(
        "/api/v1/dashboard/clients/", {"name": "Ministry of Tourism (demo)"}
    )
    assert res.status_code == 201
