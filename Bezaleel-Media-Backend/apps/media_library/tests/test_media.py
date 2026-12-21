import pytest

from apps.media_library.models import MediaAsset, Video, parse_video_url

from .helpers import make_image, png_file

pytestmark = pytest.mark.django_db
MEDIA = "/api/v1/dashboard/media/"


def upload(client, **fields):
    data = {"kind": "image", "file": png_file(), **fields}
    return client.post(MEDIA, data, format="multipart")


def test_direct_upload_creates_renditions(editor_client):
    res = upload(editor_client, alt_text="Drone shot over Accra at dusk", tags=["aerial"])
    assert res.status_code == 201, res.data
    image = res.data["image"]
    assert [r["width"] for r in image["renditions"]] == [480, 800]
    assert image["renditions"][0]["url"].startswith("http://testserver/media/")
    assert image["placeholder"].startswith("data:image/webp;base64,")
    assert (image["width"], image["height"]) == (1000, 600)
    assert res.data["tags"] == ["aerial"]


def test_small_image_gets_one_rendition_at_own_width(editor_client):
    res = editor_client.post(
        MEDIA, {"kind": "image", "file": png_file(300, 200), "alt_text": "Logo"}, format="multipart"
    )
    assert [r["width"] for r in res.data["image"]["renditions"]] == [300]


def test_alt_text_required_unless_decorative(editor_client):
    res = upload(editor_client)
    assert res.status_code == 400
    assert "Alt text is required" in res.data["alt_text"][0]
    assert upload(editor_client, is_decorative=True).status_code == 201


def test_rejects_wrong_type(editor_client):
    from django.core.files.uploadedfile import SimpleUploadedFile

    bad = SimpleUploadedFile("run.exe", b"MZ", content_type="application/octet-stream")
    res = editor_client.post(
        MEDIA, {"kind": "image", "file": bad, "alt_text": "x"}, format="multipart"
    )
    assert res.status_code == 400 and "Unsupported file" in res.data["file"][0]


def test_upload_url_direct_mode(editor_client):
    res = editor_client.post(
        f"{MEDIA}upload-url/",
        {"filename": "a.jpg", "content_type": "image/jpeg", "size": 1000, "kind": "image"},
    )
    assert res.status_code == 200 and res.data == {"method": "direct"}
    too_big = editor_client.post(
        f"{MEDIA}upload-url/",
        {
            "filename": "a.jpg",
            "content_type": "image/jpeg",
            "size": 99 * 1024 * 1024,
            "kind": "image",
        },
    )
    assert too_big.status_code == 400


def test_patch_metadata_and_focal_point(editor_client):
    asset = make_image()
    res = editor_client.patch(
        f"{MEDIA}{asset.pk}/",
        {"focal_point": {"x": 0.3, "y": 0.7}, "alt_text": "New alt"},
        format="json",
    )
    assert res.status_code == 200
    assert res.data["focal_point"] == {"x": 0.3, "y": 0.7}
    bad = editor_client.patch(
        f"{MEDIA}{asset.pk}/", {"focal_point": {"x": 2, "y": 0}}, format="json"
    )
    assert bad.status_code == 400
    clear_alt = editor_client.patch(f"{MEDIA}{asset.pk}/", {"alt_text": ""}, format="json")
    assert clear_alt.status_code == 400


def test_missing_alt_filter(editor_client):
    make_image(title="ok")
    MediaAsset.objects.filter(pk=make_image(title="gap").pk).update(alt_text="")
    res = editor_client.get(MEDIA, {"missing_alt": "true"})
    assert [a["title"] for a in res.data["results"]] == ["gap"]


def test_delete_in_use_returns_409_with_usages(publisher_client):
    asset = make_image()
    Video.objects.create(title="Reel", url="https://youtu.be/dQw4w9WgXcQ", poster=asset)
    res = publisher_client.delete(f"{MEDIA}{asset.pk}/")
    assert res.status_code == 409
    assert res.data["usages"][0]["title"] == "Reel"
    usages = publisher_client.get(f"{MEDIA}{asset.pk}/usages/")
    assert len(usages.data) == 1


def test_editor_cannot_delete_media(editor_client):
    asset = make_image()
    assert editor_client.delete(f"{MEDIA}{asset.pk}/").status_code == 403


def test_delete_unused_removes_files(publisher_client):
    asset = make_image()
    storage = asset.file.storage
    keys = [asset.file.name, *asset.renditions.values()]
    assert publisher_client.delete(f"{MEDIA}{asset.pk}/").status_code == 204
    assert not any(storage.exists(k) for k in keys)


def test_customer_cannot_use_media_api(customer_client):
    assert customer_client.get(MEDIA).status_code == 403


@pytest.mark.parametrize(
    ("url", "provider", "embed"),
    [
        (
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "youtube",
            "youtube-nocookie.com/embed/dQw4w9WgXcQ",
        ),
        ("https://youtu.be/dQw4w9WgXcQ?t=3", "youtube", "embed/dQw4w9WgXcQ"),
        ("https://vimeo.com/76979871", "vimeo", "player.vimeo.com/video/76979871"),
    ],
)
def test_parse_video_url(url, provider, embed):
    parsed = parse_video_url(url)
    assert parsed[0] == provider and embed in parsed[1]


def test_video_crud_and_main_showreel(editor_client):
    url = "/api/v1/dashboard/videos/"
    bad = editor_client.post(url, {"title": "X", "url": "https://example.com/v"})
    assert bad.status_code == 400 and "YouTube or Vimeo" in bad.data["url"][0]
    a = editor_client.post(
        url, {"title": "A", "url": "https://youtu.be/dQw4w9WgXcQ", "is_main_showreel": True}
    )
    b = editor_client.post(
        url, {"title": "B", "url": "https://vimeo.com/1", "is_main_showreel": True}
    )
    assert a.status_code == b.status_code == 201
    assert Video.objects.get(pk=b.data["id"]).is_main_showreel
    assert not Video.objects.get(pk=a.data["id"]).is_main_showreel
    assert (
        editor_client.post(f"{url}reorder/", {"ids": [b.data["id"], a.data["id"]]}).status_code
        == 204
    )
    assert Video.objects.get(pk=b.data["id"]).showreel_order == 0
