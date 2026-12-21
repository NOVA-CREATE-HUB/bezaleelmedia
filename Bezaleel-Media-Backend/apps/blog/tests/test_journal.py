import pytest
from django.urls import reverse
from django.utils import timezone

from apps.blog.models import Post
from apps.media_library.tests.helpers import make_image
from apps.portfolio.tests.factories import service

pytestmark = pytest.mark.django_db

URL = "/api/v1/dashboard/posts/"
BODY = [{"id": "b1", "type": "rich_text", "value": "<p>" + "word " * 450 + "</p>"}]


def post(title="Lighting a convention stage", published=True, **kw):
    return Post.objects.create(
        title=title,
        excerpt=kw.pop("excerpt", "How we lit a 3,000-seat hall for a four-camera stream."),
        cover=kw.pop("cover", None) or make_image(title=f"{title} cover"),
        body=kw.pop("body", BODY),
        status="published" if published else "draft",
        published_at=timezone.now() if published else None,
        **kw,
    )


def test_reading_minutes_from_body():
    assert post().reading_minutes == 3


def test_public_list_is_published_only_and_filters(api_client):
    post(category="guides", tags="lighting, church")
    post(title="Draft idea", published=False)
    post(title="Studio news", category="news")
    r = api_client.get(reverse("posts-list"))
    assert [p["title"] for p in r.data["results"]] == ["Studio news", "Lighting a convention stage"]
    r = api_client.get(reverse("posts-list"), {"category": "guides"})
    assert [p["tags"] for p in r.data["results"]] == [["lighting", "church"]]
    assert api_client.get(reverse("posts-list"), {"tag": "church"}).data["count"] == 1


def test_public_detail_has_body_related_and_seo(api_client):
    first = post(category="guides")
    post(title="Second guide", category="guides")
    r = api_client.get(reverse("posts-detail", args=[first.slug]))
    assert r.status_code == 200
    assert r.data["body"][0]["type"] == "rich_text"
    assert [p["title"] for p in r.data["related"]] == ["Second guide"]
    assert r.data["seo"]["description"].startswith("How we lit")
    assert api_client.get(reverse("posts-detail", args=["nope"])).status_code == 404


def test_draft_is_hidden(api_client):
    p = post(published=False)
    assert api_client.get(reverse("posts-detail", args=[p.slug])).status_code == 404


def test_editor_drafts_publisher_publishes(editor_client, publisher_client):
    svc = service()
    r = editor_client.post(URL, {
        "title": "Behind the Harvest stream", "excerpt": "Four cameras, one night.",
        "cover": make_image().pk, "body": BODY, "category": "behind_the_scenes",
        "services": [svc.pk],
    }, format="json")  # fmt: skip
    assert r.status_code == 201, r.data
    assert r.data["status"] == "draft" and r.data["byline"]
    pk = r.data["id"]
    assert editor_client.post(f"{URL}{pk}/publish/").status_code == 403
    assert editor_client.post(f"{URL}{pk}/submit/").status_code == 200
    r = publisher_client.post(f"{URL}{pk}/publish/")
    assert r.status_code == 200 and r.data["status"] == "published"


def test_go_live_lists_missing_items(publisher_client):
    pk = publisher_client.post(URL, {"title": "Empty"}, format="json").data["id"]
    r = publisher_client.post(f"{URL}{pk}/publish/")
    assert r.status_code == 400
    assert "Add a cover image." in str(r.data)


def test_preview_link_shows_draft(editor_client, api_client):
    p = post(published=False)
    link = editor_client.post(f"{URL}{p.pk}/preview-link/").data
    r = api_client.get(reverse("preview"), {"content_type": "blog.post", "token": link["token"]})
    assert r.status_code == 200 and r.data["title"] == p.title


def test_home_shows_latest_posts(api_client):
    post()
    r = api_client.get(reverse("home"))
    assert [p["title"] for p in r.data["latest_posts"]] == ["Lighting a convention stage"]
