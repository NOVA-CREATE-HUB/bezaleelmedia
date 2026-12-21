"""Recording events sent by the frontend server, and attributing enquiries to visits."""

import uuid
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.common.throttling import forwarded_client_ip

from . import classify
from .models import EnquiryAttribution, Event, Session

SESSION_GAP = timedelta(minutes=30)
MAX_BATCH = 25
MAX_PER_MINUTE = 120
CONTENT_TYPES = {"project", "service", "post", "page", "testimonial", "video", "client"}
FORMS = {"booking", "contact", "register", "review", "message"}
FIELDS = {
    "kind", "name", "email", "phone", "service", "preferred_date", "location", "budget",
    "description", "consent", "organisation", "password",
}  # fmt: skip
OUTBOUND = {
    "whatsapp", "phone", "email", "instagram", "youtube", "facebook", "x", "tiktok",
    "linkedin", "vimeo", "map", "other",
}  # fmt: skip
INTERACTIONS = {
    "cta_click", "nav_click", "card_click", "filter_used", "outbound_click", "share_click",
    "download", "video_play", "gallery_open", "form_start",
}  # fmt: skip


def text(value, limit=80) -> str:
    return str(value).strip()[:limit] if isinstance(value, str | int) else ""


def percent(value, allowed) -> int | None:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if number in allowed else None


def clean_value(kind: str, raw: dict) -> dict | None:
    """Keep only the known keys of each event type. None means the event is invalid."""
    raw = raw if isinstance(raw, dict) else {}
    match kind:
        case "engaged_time":
            try:
                seconds = int(raw.get("seconds"))
            except (TypeError, ValueError):
                return None
            return {"seconds": seconds} if 1 <= seconds <= 300 else None
        case "scroll_depth":
            p = percent(raw.get("percent"), (25, 50, 75, 100))
            return {"percent": p} if p else None
        case "video_progress":
            p = percent(raw.get("percent"), (25, 50, 75))
            return {"percent": p} if p else None
        case "impression" | "card_click":
            position = raw.get("position")
            out = {"list": text(raw.get("list"), 40)}
            if isinstance(position, int) and 0 <= position < 500:
                out["position"] = position
            return out
        case "cta_click" | "nav_click":
            label = text(raw.get("label"))
            return {"label": label, "location": text(raw.get("location"), 40)} if label else None
        case "filter_used":
            name = text(raw.get("filter"), 30)
            return {"filter": name, "value": text(raw.get("value"), 60)} if name else None
        case "outbound_click":
            target = text(raw.get("target"), 20).lower()
            return {"target": target if target in OUTBOUND else "other"}
        case "share_click":
            return {"network": text(raw.get("network"), 20).lower()}
        case "download":
            return {"name": text(raw.get("name"), 120)}
        case "form_view" | "form_start" | "form_submit":
            form = text(raw.get("form"), 20)
            return {"form": form} if form in FORMS else None
        case "form_abandon":
            form = text(raw.get("form"), 20)
            last = text(raw.get("last_field"), 30)
            if form not in FORMS:
                return None
            return {"form": form, "last_field": last if last in FIELDS else ""}
        case "field_completed" | "form_error":
            form, field = text(raw.get("form"), 20), text(raw.get("field"), 30)
            if form not in FORMS or field not in FIELDS:
                return None
            out = {"form": form, "field": field}
            if kind == "form_error":
                out["rule"] = text(raw.get("rule"), 40)
            return out
        case _:
            return {}


ACCEPTED = {t for t, _ in Event.Type.choices} - {"enquiry"}


@dataclass
class Visit:
    visitor: str
    device: str
    browser: str
    country: str


def visit_from_request(request) -> Visit | None:
    """The anonymous visitor behind a frontend-server request, or None to drop it."""
    meta = request.META
    if meta.get("HTTP_X_CLIENT_DNT") == "1" or meta.get("HTTP_X_CLIENT_STAFF") == "1":
        return None
    if meta.get("HTTP_X_PREVIEW") == "1":
        return None
    ip = forwarded_client_ip(request)
    ua = meta.get("HTTP_X_CLIENT_UA", "")[:400]
    if not ip or classify.is_bot(ua):
        return None
    country = meta.get("HTTP_X_CLIENT_COUNTRY", "").upper()[:2]
    return Visit(
        visitor=classify.visitor_hash(ip, ua),
        device=classify.device_of(ua),
        browser=classify.browser_of(ua),
        country=country if country.isalpha() else "",
    )


def over_cap(visitor: str, count: int) -> bool:
    key = f"analytics:cap:{visitor}:{timezone.now():%Y%m%d%H%M}"
    cache.add(key, 0, 90)
    try:
        total = cache.incr(key, count)
    except ValueError:
        total = count
    return total > MAX_PER_MINUTE


def when(raw, now):
    moment = parse_datetime(raw) if isinstance(raw, str) else None
    if moment is None or timezone.is_naive(moment):
        return now
    return min(max(moment, now - timedelta(minutes=10)), now)


def current_session(visit: Visit, first: dict, now) -> Session:
    session = (
        Session.objects.filter(visitor=visit.visitor, last_seen_at__gte=now - SESSION_GAP)
        .order_by("-last_seen_at")
        .first()
    )
    if session:
        return session
    utm = first.get("utm") if isinstance(first.get("utm"), dict) else {}
    utm_source = text(utm.get("source") or first.get("utm_source"), 60)
    utm_medium = text(utm.get("medium") or first.get("utm_medium"), 60)
    utm_campaign = text(utm.get("campaign") or first.get("utm_campaign"), 100)
    referrer = text(first.get("referrer"), 500)
    own = classify.domain_of(getattr(settings, "FRONTEND_URL", ""))
    channel, source = classify.classify(referrer, utm_source, utm_medium, own)
    return Session.objects.create(
        id=uuid.uuid4().hex,
        visitor=visit.visitor,
        started_at=now,
        last_seen_at=now,
        landing_path=text(first.get("path"), 300),
        referrer_domain=classify.domain_of(referrer)[:120],
        channel=channel,
        source=source,
        utm_source=utm_source,
        utm_medium=utm_medium,
        utm_campaign=utm_campaign,
        device=visit.device,
        browser=visit.browser,
        country=visit.country,
    )


def record(visit: Visit, raw_events: list) -> tuple[int, int]:
    """Store a batch from one visitor. Returns (accepted, dropped)."""
    raw_events = [e for e in raw_events[:MAX_BATCH] if isinstance(e, dict)]
    dropped = 0
    now = timezone.now()
    cleaned = []
    for raw in raw_events:
        kind = raw.get("type")
        value = clean_value(kind, raw.get("value")) if kind in ACCEPTED else None
        content_type = text(raw.get("content_type"), 20)
        object_id = raw.get("object_id")
        if content_type not in CONTENT_TYPES or not isinstance(object_id, int) or object_id < 1:
            content_type, object_id = "", None
        if value is None or (kind in ("impression", "card_click") and not object_id):
            dropped += 1
            continue
        cleaned.append(
            (raw, kind, value, content_type, object_id, when(raw.get("occurred_at"), now))
        )
    if not cleaned or over_cap(visit.visitor, len(cleaned)):
        return 0, len(raw_events)
    cleaned.sort(key=lambda c: c[5])
    with transaction.atomic():
        first = next((c[0] for c in cleaned if c[1] == "page_view"), cleaned[0][0])
        session = current_session(visit, first, cleaned[0][5])
        events = [
            Event(
                type=kind,
                created_at=moment,
                session=session,
                visitor=visit.visitor,
                path=text(raw.get("path"), 300),
                content_type=content_type,
                object_id=object_id,
                channel=session.channel,
                source=session.source,
                device=session.device,
                country=session.country,
                value=value,
            )
            for raw, kind, value, content_type, object_id, moment in cleaned
        ]
        Event.objects.bulk_create(events)
        Session.objects.filter(pk=session.pk).update(
            last_seen_at=max(cleaned[-1][5], session.last_seen_at),
            page_views=F("page_views") + sum(1 for e in events if e.type == "page_view"),
            interactions=F("interactions") + sum(1 for e in events if e.type in INTERACTIONS),
            engaged_seconds=F("engaged_seconds")
            + sum(e.value.get("seconds", 0) for e in events if e.type == "engaged_time"),
        )
    return len(events), dropped


def attribute_enquiry(enquiry, request) -> EnquiryAttribution | None:
    """Link a new enquiry to the visit(s) that led to it (same visitor, same day)."""
    visit = visit_from_request(request)
    if visit is None:
        return None
    sessions = list(
        Session.objects.filter(
            visitor=visit.visitor, started_at__date=timezone.localdate()
        ).order_by("started_at")
    )
    if not sessions:
        return None
    first, last = sessions[0], sessions[-1]
    seen = (
        Event.objects.filter(session__in=sessions, type="page_view")
        .exclude(content_type="")
        .values_list("content_type", "object_id")
        .distinct()
    )
    viewed = [{"type": t, "id": i} for t, i in list(seen)[:30]]
    Session.objects.filter(pk=last.pk).update(converted=True)
    Event.objects.create(
        type="enquiry", created_at=timezone.now(), session=last, visitor=visit.visitor,
        path="/book/" if enquiry.kind == "booking" else "/contact/",
        content_type="service" if enquiry.service_id else "",
        object_id=enquiry.service_id, channel=last.channel, source=last.source,
        device=last.device, country=last.country, value={"kind": enquiry.kind},
    )  # fmt: skip
    return EnquiryAttribution.objects.create(
        enquiry=enquiry,
        session=last,
        first_channel=first.channel,
        first_source=first.source,
        first_campaign=first.utm_campaign,
        last_channel=last.channel,
        last_source=last.source,
        last_campaign=last.utm_campaign,
        landing_path=first.landing_path,
        device=last.device,
        country=last.country,
        pages_viewed=sum(s.page_views for s in sessions),
        viewed=viewed,
    )
