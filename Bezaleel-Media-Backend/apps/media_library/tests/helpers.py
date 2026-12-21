import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image


def png_file(width=1000, height=600, name="photo.png"):
    buf = io.BytesIO()
    Image.new("RGB", (width, height), (30, 120, 90)).save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def make_image(width=1000, height=600, alt="Camera crew filming a church convention", **extra):
    """Create a processed MediaAsset directly (no HTTP)."""
    from django.core.files.storage import default_storage

    from apps.media_library.images import process_image
    from apps.media_library.models import MediaAsset

    upload = png_file(width, height)
    name = default_storage.save(f"library/test/{upload.name}", upload)
    asset = MediaAsset.objects.create(
        file=name, kind="image", alt_text=alt, title=extra.pop("title", "Test image"), **extra
    )
    return process_image(asset)
