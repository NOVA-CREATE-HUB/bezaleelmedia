"""Insight cards: plain-English findings over the analytics, each with a suggested action.

Every rule takes the current and previous period's numbers and returns a card or None.
Rules stay quiet when there isn't enough data to say something honest.
"""

from django.db.models import Count, Q

from . import queries
from .queries import Range

MIN_SESSIONS = 20
NAMES = {
    "whatsapp": "WhatsApp", "youtube": "YouTube", "tiktok": "TikTok", "linkedin": "LinkedIn",
    "x": "X", "direct": "direct visits", "google": "Google search",
}  # fmt: skip


def pretty(source: str) -> str:
    return NAMES.get(source, source[:1].upper() + source[1:])


def card(key, severity, title, message, action, metric=None):
    return {"id": key, "severity": severity, "title": title, "message": message,
            "action": action, "metric": metric}  # fmt: skip


def traffic_change(ctx):
    now, before = ctx["now"]["visitors"], ctx["before"]["visitors"]
    pct = queries.change(now, before)
    if pct is None or before < MIN_SESSIONS or abs(pct) < 25:
        return None
    up = pct > 0
    return card(
        "traffic_change", "good" if up else "warning",
        f"Visitors {'up' if up else 'down'} {abs(pct):.0f}%",
        f"{now} visitors this period against {before} the period before.",
        "See which channels changed under Acquisition." if up
        else "Check Acquisition for the channel that dropped, and post new work there.",
        pct,
    )  # fmt: skip


def enquiry_change(ctx):
    now, before = ctx["now"]["enquiries"], ctx["before"]["enquiries"]
    pct = queries.change(now, before)
    if pct is None or before < 3 or abs(pct) < 30:
        return None
    up = pct > 0
    return card(
        "enquiry_change", "good" if up else "critical",
        f"Enquiries {'up' if up else 'down'} {abs(pct):.0f}%",
        f"{now} enquiries this period against {before} before.",
        "Keep doing what worked: check Content that converts." if up
        else "Look at the booking funnel for a new leak, and share recent work on social.",
        pct,
    )  # fmt: skip


def views_up_enquiries_flat(ctx):
    r, prev = ctx["range"], ctx["range"].previous()

    def by_service(rng):
        views = dict(
            rng.events("page_view").filter(content_type="service")
            .values_list("object_id").annotate(n=Count("id")).values_list("object_id", "n")
        )  # fmt: skip
        enq = dict(
            rng.enquiries().exclude(service=None)
            .values_list("service_id").annotate(n=Count("id")).values_list("service_id", "n")
        )  # fmt: skip
        return views, enq

    v_now, e_now = by_service(r)
    v_before, e_before = by_service(prev)
    best = None
    for pk, views in v_now.items():
        pct = queries.change(views, v_before.get(pk, 0))
        if pct is None or views < 30 or pct < 30:
            continue
        if e_now.get(pk, 0) <= e_before.get(pk, 0) and (best is None or pct > best[1]):
            best = (pk, pct)
    if not best:
        return None
    title = queries.titles([("service", best[0])]).get(("service", best[0]), "A service")
    return card(
        "views_up_enquiries_flat", "warning",
        f"{title}: more views, no more enquiries",
        f"{title} page views are up {best[1]:.0f}% but enquiries for it are flat.",
        "Check the button and booking prompt on that page, and add a recent project to it.",
        best[1],
    )  # fmt: skip


def funnel_leak(ctx):
    rows = ctx["funnel"]["abandoned_at"]
    total = sum(r["count"] for r in rows)
    if total < 10 or not rows or not rows[0]["field"]:
        return None
    share = queries.rate(rows[0]["count"], total)
    if share < 30:
        return None
    field = rows[0]["field"].replace("_", " ")
    return card(
        "funnel_leak", "warning",
        f"{share:.0f}% of abandoned booking forms stop at “{field}”",
        f"{rows[0]['count']} of {total} visitors who gave up on the form left at the "
        f"{field} field.",
        f"Make the {field} field optional or easier, or explain why it's asked.",
        share,
    )  # fmt: skip


def form_errors(ctx):
    rows = ctx["funnel"]["errors"]
    if not rows or rows[0]["count"] < 10:
        return None
    field = (rows[0]["field"] or "").replace("_", " ")
    return card(
        "form_errors", "info",
        f"The {field} field trips people up",
        f"{rows[0]['count']} errors on the {field} field this period.",
        "Reword the hint under that field so the expected format is clear.",
        rows[0]["count"],
    )  # fmt: skip


def channel_gap(ctx):
    rows = [c for c in ctx["sources"] if c["sessions"] >= MIN_SESSIONS and c["name"] != "unknown"]
    if len(rows) < 2:
        return None
    best = max(rows, key=lambda c: c["conversion_rate"])
    worst = min(rows, key=lambda c: c["conversion_rate"])
    if not best["conversion_rate"] or best is worst:
        return None
    ratio = best["conversion_rate"] / worst["conversion_rate"] if worst["conversion_rate"] else None
    if ratio is not None and ratio < 2:
        return None
    times = f"{ratio:.1f}×" if ratio else "far"
    return card(
        "channel_gap", "info",
        f"Visitors from {pretty(best['name'])} book {times} more often",
        f"{best['conversion_rate']}% of visits from {pretty(best['name'])} lead to an enquiry, "
        f"against {worst['conversion_rate']}% from {pretty(worst['name'])}.",
        f"Put more effort into {pretty(best['name'])}; on {pretty(worst['name'])}, link to a "
        "specific project rather than the homepage.",
        ratio,
    )  # fmt: skip


def feature_candidate(ctx):
    from apps.portfolio.models import Project

    items = [i for i in ctx["content"]["content_that_converts"] if i["type"] == "project"]
    if not items:
        return None
    featured = set(Project.objects.filter(is_featured=True).values_list("pk", flat=True))
    for item in items:
        if item["id"] not in featured and item["enquiry_sessions"] >= 3:
            return card(
                "feature_candidate", "good",
                f"Feature “{item['title']}” on the homepage",
                f"It was viewed in {item['enquiry_sessions']} visits that ended in an enquiry, "
                "but it isn't featured.",
                "Mark it as featured in the project editor.",
                item["enquiry_sessions"],
            )  # fmt: skip
    return None


def low_click_through(ctx):
    for item in ctx["content"]["items"]:
        if item["impressions"] >= 200 and item["click_through_rate"] < 1:
            return card(
                "low_click_through", "info",
                f"“{item['title']}” is seen but rarely opened",
                f"{item['impressions']} people saw its card but only {item['clicks']} opened it.",
                "Try a stronger cover image or a clearer title.",
                item["click_through_rate"],
            )  # fmt: skip
    return None


def slow_response(ctx):
    hours = ctx["enquiries"]["median_response_hours"]
    if hours is None or hours <= 24:
        return None
    return card(
        "slow_response", "critical" if hours > 48 else "warning",
        f"Enquiries wait {hours:.0f} hours for a first reply",
        "Half of this period's enquiries waited longer than that before anyone acted on them.",
        "Set enquiry email alerts for the team and assign new enquiries each morning.",
        hours,
    )  # fmt: skip


def unanswered(ctx):
    from datetime import timedelta

    from django.utils import timezone

    from apps.enquiries.models import Enquiry

    stale = Enquiry.objects.filter(
        status="new", created_at__lt=timezone.now() - timedelta(days=2)
    ).count()
    if not stale:
        return None
    return card(
        "unanswered", "critical",
        f"{stale} enquir{'y' if stale == 1 else 'ies'} still new after 2 days",
        "These people are waiting to hear from Bezaleel.",
        "Open the inbox filtered to New and reply or assign them.",
        stale,
    )  # fmt: skip


def quote_win_rate(ctx):
    from apps.customers.models import Quote

    rows = (
        Quote.objects.filter(enquiry__in=ctx["range"].enquiries())
        .exclude(status__in=("withdrawn", "sent"))
        .values("enquiry__service__title")
        .annotate(total=Count("id"), won=Count("id", filter=Q(status="accepted")))
        .filter(total__gte=3)
    )
    worst = min(rows, key=lambda r: r["won"] / r["total"], default=None)
    if not worst or worst["won"] / worst["total"] >= 0.3:
        return None
    name = worst["enquiry__service__title"] or "General"
    pct = queries.rate(worst["won"], worst["total"])
    return card(
        "quote_win_rate", "warning",
        f"Only {pct:.0f}% of {name} quotes are accepted",
        f"{worst['won']} of {worst['total']} answered quotes for {name} were accepted.",
        "Review pricing for that service, or follow up declined quotes to learn why.",
        pct,
    )  # fmt: skip


def mobile_gap(ctx):
    rows = {d["name"]: d for d in ctx["devices"] if d["sessions"] >= MIN_SESSIONS}
    mobile, desktop = rows.get("mobile"), rows.get("desktop")
    if not mobile or not desktop or not desktop["conversion_rate"]:
        return None
    if mobile["conversion_rate"] >= desktop["conversion_rate"] / 2:
        return None
    return card(
        "mobile_gap", "warning",
        "Phone visitors rarely enquire",
        f"{mobile['conversion_rate']}% of phone visits lead to an enquiry against "
        f"{desktop['conversion_rate']}% on computers.",
        "Test the booking form on a phone, and make the WhatsApp button easy to reach.",
        mobile["conversion_rate"],
    )  # fmt: skip


RULES = [
    unanswered, enquiry_change, slow_response, traffic_change, views_up_enquiries_flat,
    funnel_leak, channel_gap, mobile_gap, quote_win_rate, feature_candidate,
    low_click_through, form_errors,
]  # fmt: skip
ORDER = {"critical": 0, "warning": 1, "good": 2, "info": 3}


def build(r: Range) -> list[dict]:
    acq = queries.acquisition(r)
    ctx = {
        "range": r,
        "now": queries.totals(r),
        "before": queries.totals(r.previous()),
        "funnel": queries.funnel(r),
        "content": queries.content(r),
        "enquiries": queries.enquiries(r),
        "sources": acq["sources"],
        "devices": acq["devices"],
    }
    cards = [c for rule in RULES if (c := rule(ctx))]
    return sorted(cards, key=lambda c: ORDER[c["severity"]])
