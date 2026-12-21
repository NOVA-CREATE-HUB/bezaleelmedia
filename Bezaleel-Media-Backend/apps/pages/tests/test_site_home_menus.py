import pytest
from django.utils import timezone

from apps.common.models import HomePage, SiteSettings
from apps.media_library.tests.helpers import make_image
from apps.pages.models import Page
from apps.portfolio.tests.factories import project, service

pytestmark = pytest.mark.django_db


def page(path="/about/", published=True, **kw):
    return Page.objects.create(
        title=kw.pop("title", "About Bezaleel"),
        path=path,
        body=[{"id": "a", "type": "rich_text", "value": "<p>Our story</p>"}],
        status="published" if published else "draft",
        published_at=timezone.now() if published else None,
        **kw,
    )


def test_site_shape_and_menus(api_client, admin_client_api, publisher_client):
    about = page()
    draft = page("/careers/", published=False, title="Careers")
    admin_client_api.patch(
        "/api/v1/dashboard/settings/",
        {
            "site_name": "Bezaleel Media",
            "contact_email": "hello@bezaleel.test",
            "default_seo_description": "Cinematic media production in Accra.",
        },
        format="json",
    )
    res = publisher_client.put(
        "/api/v1/dashboard/menus/main/",
        [
            {"label": "Work", "url": "/portfolio/"},
            {
                "label": "About",
                "page": about.pk,
                "children": [{"label": "Careers", "page": draft.pk}],
            },
            {"label": "YouTube", "url": "https://youtube.com/@bezaleel", "open_in_new_tab": True},
        ],
        format="json",
    )
    assert res.status_code == 200, res.data
    site = api_client.get("/api/v1/site/").data
    assert site["site_name"] == "Bezaleel Media"
    assert site["contact"]["email"] == "hello@bezaleel.test"
    main = site["menus"]["main"]
    assert [m["href"] for m in main] == ["/portfolio", "/about", "https://youtube.com/@bezaleel"]
    assert main[1]["children"] == []  # draft page hidden
    assert site["seo"]["description"] == "Cinematic media production in Accra."
    assert set(site["social"]) == {
        "instagram",
        "youtube",
        "facebook",
        "x",
        "tiktok",
        "linkedin",
        "vimeo",
    }


def test_menu_validation(publisher_client, editor_client):
    url = "/api/v1/dashboard/menus/main/"
    both = publisher_client.put(
        url, [{"label": "X", "url": "/x", "page": page().pk}], format="json"
    )
    assert both.status_code == 400
    deep = publisher_client.put(
        url,
        [
            {
                "label": "A",
                "url": "/a",
                "children": [
                    {"label": "B", "url": "/b", "children": [{"label": "C", "url": "/c"}]}
                ],
            }
        ],
        format="json",
    )
    assert deep.status_code == 400
    assert editor_client.put(url, [], format="json").status_code == 403
    assert len(editor_client.get("/api/v1/dashboard/menus/").data) == 2


def test_settings_admin_only(publisher_client, admin_client_api):
    assert publisher_client.get("/api/v1/dashboard/settings/").status_code == 403
    bad = admin_client_api.patch(
        "/api/v1/dashboard/settings/",
        {"enquiry_notification_emails": "ok@x.test, nope"},
        format="json",
    )
    assert bad.status_code == 400


def test_home_shape_and_featured(api_client, publisher_client, editor_client):
    s = service(is_featured=True)
    project("Featured film", services=[s], is_featured=True)
    project("Not featured", services=[s])
    poster = make_image()
    assert (
        editor_client.patch(
            "/api/v1/dashboard/home/", {"hero_heading": "x"}, format="json"
        ).status_code
        == 403
    )
    res = publisher_client.patch(
        "/api/v1/dashboard/home/",
        {
            "hero_heading": "We film what matters",
            "hero_poster": poster.pk,
            "hero_cta_label": "Book a project",
            "hero_cta_url": "/book/",
            "seo": {"title": "Bezaleel Media | Accra"},
        },
        format="json",
    )
    assert res.status_code == 200, res.data
    home = api_client.get("/api/v1/home/").data
    assert home["hero"]["heading"] == "We film what matters"
    assert home["hero"]["cta"] == {"label": "Book a project", "href": "/book"}
    assert home["hero"]["secondary_cta"] is None
    assert [p["title"] for p in home["featured_projects"]] == ["Featured film"]
    assert [s["title"] for s in home["featured_services"]] == [s.title]
    assert home["seo"]["title"] == "Bezaleel Media | Accra"
    assert set(home) == {
        "hero",
        "headings",
        "featured_projects",
        "featured_services",
        "clients",
        "testimonials",
        "latest_posts",
        "seo",
    }


def test_home_preview_link(editor_client, api_client):
    HomePage.load()
    link = editor_client.post("/api/v1/dashboard/home/preview-link/").data
    res = api_client.get(
        "/api/v1/preview/", {"content_type": "common.homepage", "token": link["token"]}
    )
    assert res.status_code == 200 and "hero" in res.data


def test_pages_public_and_reserved(api_client, editor_client):
    page()
    res = api_client.get("/api/v1/pages/", {"path": "about"})
    assert res.status_code == 200 and res.data["path"] == "/about/"
    assert api_client.get("/api/v1/pages/", {"path": "/nope/"}).status_code == 404
    reserved = editor_client.post(
        "/api/v1/dashboard/pages/", {"title": "x", "path": "/portfolio"}, format="json"
    )
    assert reserved.status_code == 400 and "used by the website" in reserved.data["path"][0]
    ok = editor_client.post(
        "/api/v1/dashboard/pages/", {"title": "Team", "path": "team"}, format="json"
    )
    assert ok.status_code == 201 and ok.data["path"] == "/team/"


def test_site_settings_singleton():
    SiteSettings.objects.create(site_name="A")
    SiteSettings(site_name="B").save()
    assert SiteSettings.objects.count() == 1
