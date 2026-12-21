"""Renditions, blur placeholder and dimensions for uploaded images."""

import base64
import io
import os

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

RENDITION_WIDTHS = (480, 800, 1200, 1600, 2400)


def _webp(img, quality) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=quality, method=6)
    return buf.getvalue()


def process_image(asset):
    """Create WebP renditions (never wider than the original) and a tiny blur placeholder."""
    storage = asset.file.storage
    with storage.open(asset.file.name, "rb") as fh:
        img = ImageOps.exif_transpose(Image.open(fh))
        img.load()
    width, height = img.size
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
    base, _ = os.path.splitext(asset.file.name)
    renditions = {}
    for w in RENDITION_WIDTHS:
        if w > width:
            continue
        copy = img.copy()
        copy.thumbnail((w, 100_000))
        renditions[str(w)] = storage.save(f"{base}_{w}.webp", ContentFile(_webp(copy, 80)))
    if not renditions:  # smaller than the narrowest rendition: one WebP at its own width
        renditions[str(width)] = storage.save(f"{base}_{width}.webp", ContentFile(_webp(img, 82)))
    tiny = img.copy()
    tiny.thumbnail((24, 24))
    placeholder = "data:image/webp;base64," + base64.b64encode(_webp(tiny, 40)).decode()
    type(asset).objects.filter(pk=asset.pk).update(
        width=width, height=height, renditions=renditions, placeholder=placeholder
    )
    asset.width, asset.height = width, height
    asset.renditions, asset.placeholder = renditions, placeholder
    return asset


def delete_files(asset):
    storage = asset.file.storage
    for key in [asset.file.name, *(asset.renditions or {}).values()]:
        if key:
            try:
                storage.delete(key)
            except Exception:  # noqa: BLE001, S110 - a missing file must not block deletion
                pass
