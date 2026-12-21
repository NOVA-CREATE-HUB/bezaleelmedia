import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.media_library.models import Video
from apps.media_library.tests.helpers import make_image
from apps.portfolio.models import ProjectImage

from .factories import project, service
from .factories import testimonial as add_testimonial

pytestmark = pytest.mark.django_db
CARD_KEYS = {
    "slug",
    "title",
    "client",
    "client_name",
    "services",
    "medium",
    "year",
    "location",
    "cover",
    "is_featured",
    "is_demo",
}


def test_projects_list_is_published_only_and_shaped(api_client):
    s = service()
    project("Live one", services=[s])
    project("Hidden draft", services=[s], published=False)
    res = api_client.get("/api/v1/projects/")
    assert res.status_code == 200
    assert res["Cache-Control"] == "no-cache"
    assert [p["title"] for p in res.data["results"]] == ["Live one"]
    card = res.data["results"][0]
    assert set(card) == CARD_KEYS
    assert card["services"] == [{"slug": s.slug, "title": s.title}]
    assert card["cover"]["renditions"]


def test_project_filters(api_client):
    stream, photo = service("Live Streaming"), service("Photography")
    project("Stream", services=[stream], medium="video")
    project("Shoot", services=[photo], medium="photo")
    assert [
        p["title"] for p in api_client.get("/api/v1/projects/?service=photography").data["results"]
    ] == ["Shoot"]
    assert [
        p["title"] for p in api_client.get("/api/v1/projects/?medium=video").data["results"]
    ] == ["Stream"]
    assert api_client.get("/api/v1/projects/?service=nope").data["results"] == []
    bad = api_client.get("/api/v1/projects/?medium=audio")
    assert bad.status_code == 400 and bad.data["medium"] == ["Choose photo, video or mixed."]


def test_project_list_query_count_is_flat(api_client):
    s = service()
    for i in range(6):
        project(f"P{i}", services=[s])
    with CaptureQueriesContext(connection) as ctx:
        api_client.get("/api/v1/projects/")
    assert len(ctx.captured_queries) <= 6


def test_project_detail(api_client):
    s = service()
    p = project(
        "Harvest",
        services=[s],
        body=[{"id": "a", "type": "heading", "value": {"text": "The brief", "level": 2}}],
        credits=[{"role": "Director", "name": "K. Owusu"}],
    )
    ProjectImage.objects.create(
        project=p, asset=make_image(title="g1"), caption="Wide shot", order=0
    )
    add_testimonial(p)
    project("Sibling", services=[s])
    res = api_client.get(f"/api/v1/projects/{p.slug}/")
    assert res.status_code == 200
    d = res.data
    assert d["body"][0]["type"] == "heading"
    assert d["gallery"][0]["caption"] == "Wide shot"
    assert d["testimonial"]["project_slug"] == p.slug
    assert [r["title"] for r in d["related"]] == ["Sibling"]
    assert d["seo"]["title"] == "Harvest | Bezaleel Media Production"
    assert d["seo"]["share_image"]["id"] == p.cover_id


def test_unpublished_project_is_404(api_client):
    p = project(published=False)
    assert api_client.get(f"/api/v1/projects/{p.slug}/").status_code == 404


def test_services_and_detail(api_client):
    s = service("Documentaries", order=2)
    service("Photography", order=1)
    service("Draft service", published=False)
    res = api_client.get("/api/v1/services/")
    assert [x["title"] for x in res.data] == ["Photography", "Documentaries"]
    project("Doc film", services=[s])
    detail = api_client.get(f"/api/v1/services/{s.slug}/").data
    assert [p["title"] for p in detail["projects"]] == ["Doc film"]
    assert "seo" in detail and "body" in detail


def test_showreel_main_first(api_client):
    Video.objects.create(
        title="Second",
        url="https://vimeo.com/2",
        provider="vimeo",
        embed_url="https://player.vimeo.com/video/2",
        is_showreel=True,
        showreel_order=0,
    )
    Video.objects.create(
        title="Main",
        url="https://vimeo.com/1",
        provider="vimeo",
        embed_url="https://player.vimeo.com/video/1",
        is_main_showreel=True,
        showreel_order=5,
    )
    Video.objects.create(
        title="Not a reel",
        url="https://vimeo.com/3",
        provider="vimeo",
        embed_url="https://player.vimeo.com/video/3",
    )
    assert [v["title"] for v in api_client.get("/api/v1/showreel/").data] == ["Main", "Second"]


def test_clients_page(api_client):
    p = project()
    add_testimonial(p)
    res = api_client.get("/api/v1/clients/").data
    assert res["clients"][0]["name"] == "Grace Chapel (demo)"
    assert res["testimonials"][0]["author_name"] == "Ama Mensah (demo)"
