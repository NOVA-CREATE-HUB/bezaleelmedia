"""Dashboard numbers, computed with database aggregation over a date range."""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from django.db.models import Avg, Count, F, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.enquiries.models import Enquiry

from .models import Event, Session

ATTRIBUTION_FIELD = {
    "channel": "last_channel",
    "source": "last_source",
    "device": "device",
    "country": "country",
}


@dataclass
class Range:
    start: date
    end: date  # inclusive
    channel: str = ""
    source: str = ""
    device: str = ""
    country: str = ""

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    @property
    def since(self) -> datetime:
        return timezone.make_aware(datetime.combine(self.start, time.min))

    @property
    def until(self) -> datetime:
        return timezone.make_aware(datetime.combine(self.end + timedelta(days=1), time.min))

    def previous(self) -> "Range":
        end = self.start - timedelta(days=1)
        return Range(end - timedelta(days=self.days - 1), end, self.channel, self.source,
                     self.device, self.country)  # fmt: skip

    def filters(self, prefix="") -> Q:
        q = Q()
        for name in ("channel", "source", "device", "country"):
            value = getattr(self, name)
            if value:
                q &= Q(**{f"{prefix}{name}": value})
        return q

    def attribution_filters(self) -> Q:
        q = Q()
        for name in ("channel", "source", "device", "country"):
            value = getattr(self, name)
            if value:
                q &= Q(**{f"attribution__{ATTRIBUTION_FIELD[name]}": value})
        return q

    def sessions(self):
        return Session.objects.filter(started_at__gte=self.since, started_at__lt=self.until).filter(
            self.filters()
        )

    def events(self, *types):
        qs = Event.objects.filter(created_at__gte=self.since, created_at__lt=self.until).filter(
            self.filters()
        )
        return qs.filter(type__in=types) if types else qs

    def enquiries(self):
        qs = Enquiry.objects.filter(created_at__gte=self.since, created_at__lt=self.until).exclude(
            status="spam"
        )
        return qs.filter(self.attribution_filters())


def change(now, before) -> float | None:
    if not before:
        return None
    return round((now - before) / before * 100, 1)


def rate(part, whole) -> float:
    return round(part / whole * 100, 1) if whole else 0.0


def totals(r: Range) -> dict:
    s = r.sessions().aggregate(
        sessions=Count("id"),
        visitors=Count("visitor", distinct=True),
        views=Sum("page_views"),
        engaged=Sum("engaged_seconds"),
        bounced=Count("id", filter=Q(page_views__lte=1, interactions=0, engaged_seconds__lt=10)),
        converted=Count("id", filter=Q(converted=True)),
    )
    sessions = s["sessions"] or 0
    enquiries = r.enquiries().count()
    return {
        "visitors": s["visitors"] or 0,
        "sessions": sessions,
        "page_views": s["views"] or 0,
        "avg_engaged_seconds": round((s["engaged"] or 0) / sessions) if sessions else 0,
        "bounce_rate": rate(s["bounced"], sessions),
        "enquiries": enquiries,
        "conversion_rate": rate(s["converted"], sessions),
    }


def overview(r: Range, compare=True) -> dict:
    now = totals(r)
    data = {"metrics": [], "series": [], "on_site_now": on_site_now()}
    before = totals(r.previous()) if compare else {}
    for key, value in now.items():
        data["metrics"].append(
            {"key": key, "value": value, "previous": before.get(key),
             "change": change(value, before.get(key)) if compare else None}
        )  # fmt: skip
    visits = {
        row["day"]: row
        for row in r.sessions()
        .annotate(day=TruncDate("started_at"))
        .values("day")
        .annotate(visitors=Count("visitor", distinct=True), views=Sum("page_views"))
    }
    enquiries = dict(
        r.enquiries()
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(n=Count("id"))
        .values_list("day", "n")
    )
    for i in range(r.days):
        day = r.start + timedelta(days=i)
        row = visits.get(day, {})
        data["series"].append(
            {"date": day, "visitors": row.get("visitors", 0),
             "page_views": row.get("views") or 0, "enquiries": enquiries.get(day, 0)}
        )  # fmt: skip
    return data


def on_site_now() -> int:
    since = timezone.now() - timedelta(minutes=5)
    return Session.objects.filter(last_seen_at__gte=since).values("visitor").distinct().count()


def breakdown(r: Range, field: str, limit=10) -> list[dict]:
    rows = (
        r.sessions()
        .values(field)
        .annotate(
            sessions=Count("id"),
            visitors=Count("visitor", distinct=True),
            converted=Count("id", filter=Q(converted=True)),
        )
        .order_by("-sessions")[:limit]
    )
    enquiries = dict(
        r.enquiries()
        .values_list(f"attribution__{ATTRIBUTION_FIELD[field]}")
        .annotate(n=Count("id"))
        .values_list(f"attribution__{ATTRIBUTION_FIELD[field]}", "n")
    ) if field in ("channel", "source", "device", "country") else {}  # fmt: skip
    booked = dict(
        r.enquiries()
        .filter(status__in=("booked", "completed"))
        .values_list(f"attribution__{ATTRIBUTION_FIELD[field]}")
        .annotate(n=Count("id"))
        .values_list(f"attribution__{ATTRIBUTION_FIELD[field]}", "n")
    ) if enquiries else {}  # fmt: skip
    return [
        {
            "name": row[field] or "unknown",
            "sessions": row["sessions"],
            "visitors": row["visitors"],
            "enquiries": enquiries.get(row[field], 0),
            "bookings": booked.get(row[field], 0),
            "conversion_rate": rate(row["converted"], row["sessions"]),
        }
        for row in rows
    ]


def acquisition(r: Range) -> dict:
    campaigns = (
        r.sessions()
        .exclude(utm_campaign="")
        .values("utm_campaign")
        .annotate(sessions=Count("id"), converted=Count("id", filter=Q(converted=True)))
        .order_by("-sessions")[:10]
    )
    return {
        "channels": breakdown(r, "channel"),
        "sources": breakdown(r, "source"),
        "devices": breakdown(r, "device"),
        "countries": breakdown(r, "country"),
        "campaigns": [
            {
                "name": c["utm_campaign"],
                "sessions": c["sessions"],
                "conversion_rate": rate(c["converted"], c["sessions"]),
            }
            for c in campaigns
        ],  # fmt: skip
        "landing_pages": list(
            r.sessions()
            .values(path=F("landing_path"))
            .annotate(sessions=Count("id"), converted=Count("id", filter=Q(converted=True)))
            .order_by("-sessions")[:10]
        ),
    }


def titles(pairs) -> dict:
    """{(type, id): title} for content referenced by events."""
    from apps.pages.models import Page
    from apps.portfolio.models import Project
    from apps.services.models import Service

    models = {"project": Project, "service": Service, "page": Page}
    try:
        from apps.blog.models import Post

        models["post"] = Post
    except ImportError:
        pass
    wanted: dict[str, set] = {}
    for kind, pk in pairs:
        if kind in models:
            wanted.setdefault(kind, set()).add(pk)
    out = {}
    for kind, ids in wanted.items():
        for pk, title in models[kind].objects.filter(pk__in=ids).values_list("pk", "title"):
            out[(kind, pk)] = title
    return out


def content(r: Range, kind: str = "", limit=15) -> dict:
    events = r.events().exclude(content_type="")
    if kind:
        events = events.filter(content_type=kind)
    rows = list(
        events.values("content_type", "object_id")
        .annotate(
            views=Count("id", filter=Q(type="page_view")),
            impressions=Count("id", filter=Q(type="impression")),
            clicks=Count("id", filter=Q(type="card_click")),
            video_plays=Count("id", filter=Q(type="video_play")),
            video_completes=Count("id", filter=Q(type="video_complete")),
            converting_sessions=Count(
                "session", filter=Q(type="page_view", session__converted=True), distinct=True
            ),
        )
        .order_by("-views")[:limit]
    )
    engaged = {
        (row["content_type"], row["object_id"]): row["seconds"]
        for row in r.events("page_view")
        .exclude(content_type="")
        .values("content_type", "object_id")
        .annotate(seconds=Avg("session__engaged_seconds"))
    }
    names = titles((row["content_type"], row["object_id"]) for row in rows)
    items = [
        {
            "type": row["content_type"],
            "id": row["object_id"],
            "title": names.get((row["content_type"], row["object_id"]), "(deleted)"),
            "views": row["views"],
            "impressions": row["impressions"],
            "clicks": row["clicks"],
            "click_through_rate": rate(row["clicks"], row["impressions"]),
            "avg_session_engaged_seconds": round(
                engaged.get((row["content_type"], row["object_id"])) or 0
            ),
            "video_completion_rate": rate(row["video_completes"], row["video_plays"]),
            "enquiry_sessions": row["converting_sessions"],
        }
        for row in rows
    ]
    converting = sorted(
        (i for i in items if i["enquiry_sessions"]), key=lambda i: -i["enquiry_sessions"]
    )[:5]
    depth = dict(
        r.events("scroll_depth")
        .values_list("value__percent")
        .annotate(n=Count("id"))
        .values_list("value__percent", "n")
    )
    scroll = [{"percent": p, "count": depth.get(p, 0)} for p in (25, 50, 75, 100)]
    return {"items": items, "content_that_converts": converting, "scroll_depth": scroll}


def funnel(r: Range, form="booking") -> dict:
    def sessions_with(kind):
        return r.events(kind).filter(value__form=form).values("session").distinct().count()

    steps = [
        {"step": "viewed", "sessions": sessions_with("form_view")},
        {"step": "started", "sessions": sessions_with("form_start")},
        {"step": "submitted", "sessions": sessions_with("form_submit")},
    ]
    for prev, step in zip(steps, steps[1:], strict=False):
        step["drop_off_rate"] = rate(prev["sessions"] - step["sessions"], prev["sessions"])
    steps[0]["drop_off_rate"] = 0.0
    fields = list(
        r.events("field_completed")
        .filter(value__form=form)
        .values(field=F("value__field"))
        .annotate(sessions=Count("session", distinct=True))
        .order_by("-sessions")
    )
    errors = list(
        r.events("form_error")
        .filter(value__form=form)
        .values(field=F("value__field"), rule=F("value__rule"))
        .annotate(count=Count("id"))
        .order_by("-count")[:10]
    )
    abandons = list(
        r.events("form_abandon")
        .filter(value__form=form)
        .values(field=F("value__last_field"))
        .annotate(count=Count("id"))
        .order_by("-count")[:10]
    )
    return {"form": form, "steps": steps, "fields": fields, "errors": errors,
            "abandoned_at": abandons}  # fmt: skip


def counts(r: Range, kind: str, key: str, limit=10) -> list[dict]:
    return list(
        r.events(kind)
        .values(name=F(f"value__{key}"))
        .annotate(count=Count("id"), sessions=Count("session", distinct=True))
        .order_by("-count")[:limit]
    )


def engagement(r: Range) -> dict:
    sessions = r.sessions().count()
    ctas = counts(r, "cta_click", "label")
    for row in ctas:
        row["click_rate"] = rate(row["sessions"], sessions)
    return {
        "cta_clicks": ctas,
        "outbound_clicks": counts(r, "outbound_click", "target"),
        "filters_used": list(
            r.events("filter_used")
            .values(filter=F("value__filter"), choice=F("value__value"))
            .annotate(count=Count("id"))
            .order_by("-count")[:15]
        ),
        "shares": counts(r, "share_click", "network"),
        "downloads": counts(r, "download", "name"),
        "video": r.events("video_play", "video_complete").aggregate(
            plays=Count("id", filter=Q(type="video_play")),
            completes=Count("id", filter=Q(type="video_complete")),
        ),
        "gallery": r.events("gallery_open", "gallery_image_view").aggregate(
            opens=Count("id", filter=Q(type="gallery_open")),
            images_viewed=Count("id", filter=Q(type="gallery_image_view")),
        ),
    }


def response_hours(qs) -> float | None:
    """Median hours from enquiry to the first staff action on it."""
    from django.contrib.contenttypes.models import ContentType

    from apps.common.models import ActivityLog

    ct = ContentType.objects.get_for_model(Enquiry)
    firsts = dict(
        ActivityLog.objects.filter(
            content_type=ct, object_id__in=[str(i) for i in qs.values_list("pk", flat=True)]
        )
        .values("object_id")
        .annotate(first=models_min("created_at"))
        .values_list("object_id", "first")
    )
    hours = sorted(
        (firsts[str(e.pk)] - e.created_at).total_seconds() / 3600
        for e in qs.only("pk", "created_at")
        if str(e.pk) in firsts
    )
    if not hours:
        return None
    return round(hours[len(hours) // 2], 1)


def models_min(field):
    from django.db.models import Min

    return Min(field)


def enquiries(r: Range) -> dict:
    from apps.customers.models import Quote

    qs = r.enquiries()

    def by(field):
        return list(qs.values(label=F(field)).annotate(count=Count("id")).order_by("-count")[:10])

    pipeline = dict(qs.values_list("status").annotate(n=Count("id")).values_list("status", "n"))
    total = sum(pipeline.values())
    quoted = sum(pipeline.get(s, 0) for s in ("quoted", "booked", "completed"))
    booked = sum(pipeline.get(s, 0) for s in ("booked", "completed"))
    lead = [
        (e.preferred_date - e.created_at.date()).days
        for e in qs.exclude(preferred_date=None).only("preferred_date", "created_at")
    ]
    quotes = Quote.objects.filter(enquiry__in=qs)
    won = quotes.filter(status="accepted")
    return {
        "total": total,
        "by_kind": by("kind"),
        "by_service": by("service__title"),
        "by_budget": by("budget_label"),
        "by_location": by("location"),
        "by_source": by("attribution__last_source"),
        "pipeline": [
            {"status": s, "count": pipeline.get(s, 0)}
            for s in ("new", "in_progress", "quoted", "booked", "completed", "closed")
        ],
        "quote_rate": rate(quoted, total),
        "booking_rate": rate(booked, total),
        "avg_lead_time_days": round(sum(lead) / len(lead)) if lead else None,
        "median_response_hours": response_hours(qs),
        "quotes": {
            "sent": quotes.exclude(status="withdrawn").count(),
            "accepted": won.count(),
            "win_rate": rate(won.count(), quotes.exclude(status="withdrawn").count()),
            "accepted_value": won.aggregate(v=Sum("amount"))["v"] or 0,
        },
        "accepted_value_by_service": list(
            won.values(label=F("enquiry__service__title"))
            .annotate(value=Sum("amount"), count=Count("id"))
            .order_by("-value")
        ),
        "accepted_value_by_source": list(
            won.values(label=F("enquiry__attribution__last_source"))
            .annotate(value=Sum("amount"), count=Count("id"))
            .order_by("-value")
        ),
    }


def customers(r: Range) -> dict:
    from django.contrib.auth import get_user_model

    from apps.clients.models import Testimonial
    from apps.customers.models import CustomerProfile

    profiles = CustomerProfile.objects.filter(created_at__gte=r.since, created_at__lt=r.until)
    repeat = (
        get_user_model()
        .objects.filter(groups__name="Customer")
        .annotate(n=Count("bookings"))
        .filter(n__gte=2)
        .count()
    )
    reviews = Testimonial.objects.filter(
        submitted_by__isnull=False, created_at__gte=r.since, created_at__lt=r.until
    )
    return {
        "signups": profiles.count(),
        "verified": profiles.exclude(email_verified_at=None).count(),
        "repeat_customers": repeat,
        "bookings_with_account": r.enquiries().exclude(customer=None).count(),
        "reviews_submitted": reviews.count(),
        "reviews_published": reviews.filter(status="published").count(),
    }


def realtime() -> dict:
    since = timezone.now() - timedelta(minutes=5)
    events = Event.objects.filter(created_at__gte=since)
    return {
        "visitors": on_site_now(),
        "page_views": events.filter(type="page_view").count(),
        "top_pages": list(
            events.filter(type="page_view")
            .values("path")
            .annotate(views=Count("id"))
            .order_by("-views")[:10]
        ),
        "recent": list(
            events.order_by("-created_at").values("type", "path", "created_at", "device", "source")[
                :20
            ]
        ),
    }


def item_stats(kind: str, pk: int, days=30) -> dict:
    """The stats block on a project / service / post editor."""
    end = timezone.localdate()
    r = Range(end - timedelta(days=days - 1), end)
    agg = (
        r.events()
        .filter(content_type=kind, object_id=pk)
        .aggregate(
            views=Count("id", filter=Q(type="page_view")),
            visitors=Count("visitor", filter=Q(type="page_view"), distinct=True),
            impressions=Count("id", filter=Q(type="impression")),
            clicks=Count("id", filter=Q(type="card_click")),
            enquiry_sessions=Count(
                "session", filter=Q(type="page_view", session__converted=True), distinct=True
            ),
        )
    )
    agg["click_through_rate"] = rate(agg["clicks"], agg["impressions"])
    agg["days"] = days
    return agg
