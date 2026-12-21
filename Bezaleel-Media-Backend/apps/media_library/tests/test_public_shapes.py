import pytest
from rest_framework.test import APIRequestFactory

from apps.media_library.models import Video
from apps.media_library.serializers import ImageSerializer, VideoSerializer

from .helpers import make_image

pytestmark = pytest.mark.django_db


def test_image_shape_matches_frontend_schema():
    asset = make_image(2600, 1300)
    asset.focal_x, asset.focal_y = 0.4, 0.6
    request = APIRequestFactory().get("/")
    data = ImageSerializer(asset, context={"request": request}).data
    assert set(data) == {
        "id",
        "alt",
        "width",
        "height",
        "focal_point",
        "renditions",
        "placeholder",
        "caption",
        "credit",
    }
    assert [r["width"] for r in data["renditions"]] == [480, 800, 1200, 1600, 2400]
    assert data["focal_point"] == {"x": 0.4, "y": 0.6}


def test_decorative_image_has_empty_alt():
    asset = make_image(is_decorative=True)
    assert ImageSerializer(asset).data["alt"] == ""


def test_video_shape():
    video = Video(title="Reel", url="https://youtu.be/dQw4w9WgXcQ")
    video.clean()
    video.save()
    data = VideoSerializer(video).data
    assert data["provider"] == "youtube"
    assert data["embed_url"] == "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    assert data["poster"] is None
