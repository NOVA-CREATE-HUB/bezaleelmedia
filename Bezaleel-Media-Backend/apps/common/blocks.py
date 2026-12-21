"""Flexible content bodies: a list of {id, type, value} blocks.

The database stores references (image and video IDs). The public API expands
them into full Image / Video objects, loading each kind in one query.
"""

import uuid

import nh3
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

BLOCK_TYPES = ("heading", "rich_text", "image", "gallery", "video", "quote", "credits")

ALLOWED_TAGS = {
    "p", "br", "strong", "b", "em", "i", "u", "a", "ul", "ol", "li",
    "h2", "h3", "h4", "blockquote",
}  # fmt: skip
ALLOWED_ATTRIBUTES = {"a": {"href", "title"}}


def sanitize_html(html: str) -> str:
    return nh3.clean(
        html or "",
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        link_rel="noopener noreferrer",
        url_schemes={"http", "https", "mailto", "tel"},
    ).strip()


def _err(index, message):
    return serializers.ValidationError([f"Block {index + 1}: {message}"])


def _text(value, key, index, required=True, max_length=None):
    text = value.get(key, "") if isinstance(value, dict) else ""
    if not isinstance(text, str):
        raise _err(index, f"'{key}' must be text.")
    text = text.strip()
    if required and not text:
        raise _err(index, f"'{key}' is required.")
    if max_length and len(text) > max_length:
        raise _err(index, f"'{key}' must be at most {max_length} characters.")
    return text


def validate_blocks(blocks) -> list:
    """Validate and normalise a body on write. Raises ValidationError with plain messages."""
    from apps.media_library.models import MediaAsset, Video

    if blocks in (None, ""):
        return []
    if not isinstance(blocks, list):
        raise serializers.ValidationError(["The body must be a list of blocks."])
    clean, image_ids, video_ids = [], set(), set()
    for i, block in enumerate(blocks):
        if not isinstance(block, dict):
            raise _err(i, "must be an object with type and value.")
        kind, value = block.get("type"), block.get("value")
        if kind not in BLOCK_TYPES:
            raise _err(i, f"unknown block type '{kind}'.")
        if kind == "heading":
            level = value.get("level", 2) if isinstance(value, dict) else 2
            if level not in (2, 3, 4):
                raise _err(i, "heading level must be 2, 3 or 4.")
            value = {"text": _text(value, "text", i, max_length=200), "level": level}
        elif kind == "rich_text":
            if not isinstance(value, str):
                raise _err(i, "rich text must be HTML text.")
            value = sanitize_html(value)
            if not value:
                raise _err(i, "rich text is empty.")
        elif kind == "image":
            image = value.get("image") if isinstance(value, dict) else None
            if not isinstance(image, int):
                raise _err(i, "choose an image.")
            image_ids.add(image)
            value = {"image": image, "caption": _text(value, "caption", i, False, 300)}
        elif kind == "gallery":
            images = value.get("images") if isinstance(value, dict) else None
            if (
                not isinstance(images, list)
                or not images
                or not all(isinstance(x, int) for x in images)
            ):
                raise _err(i, "choose at least one image for the gallery.")
            image_ids.update(images)
            value = {"images": images}
        elif kind == "video":
            video = value.get("video") if isinstance(value, dict) else None
            if not isinstance(video, int):
                raise _err(i, "choose a video.")
            video_ids.add(video)
            value = {"video": video}
        elif kind == "quote":
            value = {
                "text": _text(value, "text", i, max_length=1000),
                "attribution": _text(value, "attribution", i, False, 200),
            }
        elif kind == "credits":
            if not isinstance(value, list):
                raise _err(i, "credits must be a list of roles and names.")
            value = [
                {
                    "role": _text(c, "role", i, max_length=80),
                    "name": _text(c, "name", i, max_length=120),
                }
                for c in value
            ]
        block_id = str(block.get("id") or "")[:20] or uuid.uuid4().hex[:8]
        clean.append({"id": block_id, "type": kind, "value": value})
    found_images = set(
        MediaAsset.objects.filter(pk__in=image_ids, kind="image").values_list("pk", flat=True)
    )
    if missing := image_ids - found_images:
        raise serializers.ValidationError([f"These images no longer exist: {sorted(missing)}."])
    found_videos = set(Video.objects.filter(pk__in=video_ids).values_list("pk", flat=True))
    if missing := video_ids - found_videos:
        raise serializers.ValidationError([f"These videos no longer exist: {sorted(missing)}."])
    return clean


def expand_blocks(blocks, context=None) -> list:
    """Public shape: image and video references become full objects; dangling ones are dropped."""
    from apps.media_library.models import MediaAsset, Video
    from apps.media_library.serializers import ImageSerializer, VideoSerializer

    blocks = blocks or []
    image_ids, video_ids = set(), set()
    for b in blocks:
        v = b.get("value") if isinstance(b, dict) else None
        if b.get("type") == "image" and isinstance(v, dict):
            image_ids.add(v.get("image"))
        elif b.get("type") == "gallery" and isinstance(v, dict):
            image_ids.update(v.get("images") or [])
        elif b.get("type") == "video" and isinstance(v, dict):
            video_ids.add(v.get("video"))
    images = MediaAsset.objects.in_bulk([i for i in image_ids if isinstance(i, int)])
    videos = Video.objects.select_related("poster", "file").in_bulk(
        [i for i in video_ids if isinstance(i, int)]
    )

    def image(pk):
        asset = images.get(pk)
        if asset is None or not asset.renditions:
            return None
        return ImageSerializer(asset, context=context or {}).data

    out = []
    for b in blocks:
        kind, value = b.get("type"), b.get("value")
        if kind == "image":
            img = image(value.get("image"))
            if img is None:
                continue
            value = {"image": img, "caption": value.get("caption", "")}
        elif kind == "gallery":
            imgs = [x for x in (image(pk) for pk in value.get("images", [])) if x]
            if not imgs:
                continue
            value = {"images": imgs}
        elif kind == "video":
            video = videos.get(value.get("video"))
            if video is None:
                continue
            value = VideoSerializer(video, context=context or {}).data
        out.append({"id": b.get("id"), "type": kind, "value": value})
    return out


class BlockSerializer(serializers.Serializer):
    id = serializers.CharField()
    type = serializers.ChoiceField(choices=BLOCK_TYPES)
    value = serializers.JSONField()


@extend_schema_field(BlockSerializer(many=True))
class BlocksField(serializers.JSONField):
    """Dashboard field: raw stored blocks, validated and sanitised on write."""

    def to_internal_value(self, data):
        return validate_blocks(super().to_internal_value(data))


@extend_schema_field(BlockSerializer(many=True))
class ExpandedBlocksField(serializers.Field):
    """Public field: blocks with media expanded."""

    def __init__(self, **kwargs):
        kwargs.setdefault("read_only", True)
        super().__init__(**kwargs)

    def to_representation(self, value):
        return expand_blocks(value, self.context)
