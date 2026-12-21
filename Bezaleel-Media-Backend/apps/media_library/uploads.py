"""Upload rules and the presigned direct-to-bucket flow."""

import os
import uuid

from django.conf import settings
from django.core.files.storage import default_storage
from django.utils import timezone
from rest_framework.exceptions import ValidationError

MB = 1024 * 1024
RULES = {
    "image": {
        "extensions": {".jpg", ".jpeg", ".png", ".webp"},
        "types": {"image/jpeg", "image/png", "image/webp"},
        "max": 15 * MB,
        "label": "JPG, PNG or WebP images up to 15 MB",
    },
    "document": {
        "extensions": {".pdf", ".docx"},
        "types": {
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        "max": 20 * MB,
        "label": "PDF or Word documents up to 20 MB",
    },
    "video": {
        "extensions": {".mp4", ".webm"},
        "types": {"video/mp4", "video/webm"},
        "max": 60 * MB,
        "label": "MP4 or WebM videos up to 60 MB",
    },
}


def check(kind: str, filename: str, content_type: str, size: int) -> str:
    """Validate an upload; returns the normalised extension."""
    rule = RULES.get(kind)
    if not rule:
        raise ValidationError({"kind": "Choose image, document or video."})
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in rule["extensions"] or content_type not in rule["types"]:
        raise ValidationError({"file": f"Unsupported file. Upload {rule['label']}."})
    if size <= 0 or size > rule["max"]:
        raise ValidationError({"file": f"This file is too large. Upload {rule['label']}."})
    return ext


def new_key(ext: str) -> str:
    now = timezone.now()
    return f"library/{now:%Y}/{now:%m}/{uuid.uuid4().hex}{ext}"


def uses_bucket() -> bool:
    return bool(getattr(settings, "USE_S3", False))


def _client():
    return default_storage.connection.meta.client


def presign(key: str, content_type: str) -> str:
    return _client().generate_presigned_url(
        "put_object",
        Params={"Bucket": default_storage.bucket_name, "Key": key, "ContentType": content_type},
        ExpiresIn=600,
    )


def head(key: str) -> dict | None:
    try:
        meta = _client().head_object(Bucket=default_storage.bucket_name, Key=key)
    except Exception:  # noqa: BLE001 - missing or unreadable object
        return None
    return {"size": meta.get("ContentLength", 0), "content_type": meta.get("ContentType", "")}
