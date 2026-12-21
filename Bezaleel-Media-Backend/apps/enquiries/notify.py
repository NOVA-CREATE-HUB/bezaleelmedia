from django.conf import settings

from apps.common.mail import frontend, send
from apps.common.models import SiteSettings


def staff_recipients() -> list[str]:
    configured = SiteSettings.load().enquiry_notification_emails or ""
    emails = [e.strip() for e in configured.split(",") if e.strip()]
    return emails or list(getattr(settings, "ENQUIRY_NOTIFY_EMAILS", []))


def notify_new_enquiry(enquiry) -> None:
    recipients = staff_recipients()
    if not recipients:
        return
    lines = [
        f"Reference: {enquiry.reference}",
        f"Type: {enquiry.get_kind_display()}",
        f"Name: {enquiry.name}",
        f"Email: {enquiry.email}",
        f"Phone: {enquiry.phone or '-'}",
        f"Service: {enquiry.service.title if enquiry.service else '-'}",
        f"Budget: {enquiry.budget_label or '-'}",
        f"Preferred date: {enquiry.preferred_date or '-'}",
        f"Location: {enquiry.location or '-'}",
        "",
        enquiry.description,
        "",
        f"Open the dashboard: {frontend('/dashboard/enquiries')}",
    ]
    send(
        f"New {enquiry.get_kind_display().lower()} enquiry {enquiry.reference}",
        "\n".join(lines),
        recipients,
    )
