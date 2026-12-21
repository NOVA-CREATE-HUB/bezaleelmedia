"""Sending email without letting a mail outage break a request."""

import logging

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def send(subject: str, body: str, to: list[str] | str) -> bool:
    recipients = [to] if isinstance(to, str) else [t for t in to if t]
    if not recipients:
        return False
    try:
        send_mail(subject=subject, message=body, from_email=None, recipient_list=recipients)
    except Exception:  # noqa: BLE001 - mail problems are logged, never shown to the visitor
        logger.exception("Email to %s failed: %s", recipients, subject)
        return False
    return True


def frontend(path: str) -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}{path}"
