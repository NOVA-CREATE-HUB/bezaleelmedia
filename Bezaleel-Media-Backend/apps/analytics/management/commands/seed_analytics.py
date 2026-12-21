"""Sixty days of believable demo analytics so the dashboard isn't empty in a demo.

Everything created here is flagged is_demo and removed by --flush-demo.
"""

import random
import uuid
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.analytics.collect import INTERACTIONS
from apps.analytics.models import EnquiryAttribution, Event, Session
from apps.enquiries.models import BudgetRange, Enquiry
from apps.portfolio.models import Project
from apps.services.models import Service

SOURCES = [  # (channel, source, weight, how likely a visit leads to an enquiry)
    ("social", "instagram", 30, 0.012),
    ("social", "whatsapp", 14, 0.045),
    ("search", "google", 20, 0.025),
    ("direct", "direct", 16, 0.02),
    ("social", "facebook", 8, 0.01),
    ("social", "youtube", 6, 0.015),
    ("referral", "ghanaweb.com", 3, 0.01),
    ("email", "newsletter", 3, 0.03),
]
DEVICES = [("mobile", 68), ("desktop", 25), ("tablet", 7)]
COUNTRIES = [("GH", 82), ("NG", 6), ("GB", 5), ("US", 4), ("", 3)]
CTAS = ["Book a project", "See our work", "Watch the showreel", "Get a quote"]
OUTBOUND = [("whatsapp", 6), ("phone", 2), ("instagram", 3), ("youtube", 2), ("email", 1)]
FIELDS = [
    "name",
    "email",
    "phone",
    "service",
    "preferred_date",
    "location",
    "budget",
    "description",
]
NAMES = ["Kwame A.", "Efua M.", "Yaw B.", "Akosua D.", "Kojo F.", "Abena O.", "Nana K.", "Esi T."]
PLACES = ["Accra", "Kumasi", "Takoradi", "Tema", "Cape Coast", "Ho"]


def pick(rng, pairs):
    return rng.choices([p[0] for p in pairs], weights=[p[-1] for p in pairs])[0]


class Command(BaseCommand):
    help = "Seed 60 days of demo analytics (flagged as demo). --flush-demo removes it."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=60)
        parser.add_argument("--per-day", type=int, default=45, help="Average visits a day")
        parser.add_argument("--flush-demo", action="store_true", help="Only remove demo analytics")
        parser.add_argument("--seed", type=int, default=2026)

    def handle(self, *args, days, per_day, flush_demo, seed, **options):
        flushed = self.flush()
        if flush_demo:
            self.stdout.write(f"Removed {flushed} demo visits and their events.")
            return
        projects = list(Project.objects.published().values_list("pk", "slug"))
        services = list(Service.objects.published().values_list("pk", "slug"))
        if not projects or not services:
            self.stdout.write("Publish some services and projects first; nothing seeded.")
            return
        rng = random.Random(seed)  # noqa: S311 - repeatable demo data, not security
        bands = list(BudgetRange.objects.filter(range_set__is_active=True, is_active=True))
        with transaction.atomic():
            counts = self.generate(rng, days, per_day, projects, services, bands)
        self.stdout.write(
            "Seeded {sessions} demo visits, {events} events and {enquiries} demo enquiries.".format(
                **counts
            )
        )

    def flush(self) -> int:
        Enquiry.objects.filter(is_demo=True, attribution__session__is_demo=True).delete()
        n, _ = Session.objects.filter(is_demo=True).delete()
        return n

    def generate(self, rng, days, per_day, projects, services, bands):
        today = timezone.localdate()
        sessions, events, enquiries = [], [], []
        for d in range(days, 0, -1):
            day = today - timedelta(days=d)
            growth = 0.75 + 0.5 * (days - d) / days  # traffic grows over the period
            weekend = 1.25 if day.weekday() >= 5 else 1.0
            for _ in range(max(1, int(rng.gauss(per_day * growth * weekend, per_day * 0.15)))):
                channel, source, _, rate = rng.choices(SOURCES, weights=[x[2] for x in SOURCES])[0]
                device = pick(rng, DEVICES)
                start = timezone.make_aware(
                    datetime.combine(day, time(rng.choice(range(7, 23)), rng.randrange(60)))
                )
                visit = self.visit(rng, start, channel, source, device, projects, services, rate)
                sessions.append(visit["session"])
                events.extend(visit["events"])
                if visit["enquiry"]:
                    enquiries.append(visit)
        Session.objects.bulk_create(sessions, batch_size=500)
        Event.objects.bulk_create(events, batch_size=1000)
        for visit in enquiries:
            self.enquiry(rng, visit, services, bands)
        return {"sessions": len(sessions), "events": len(events), "enquiries": len(enquiries)}

    def visit(self, rng, start, channel, source, device, projects, services, rate):
        mobile_penalty = 0.6 if device == "mobile" else 1.0
        converts = rng.random() < rate * mobile_penalty * 3
        landing_project = rng.random() < 0.45
        landing = rng.choice(projects) if landing_project else None
        session = Session(
            id=uuid.uuid4().hex, visitor=uuid.uuid4().hex, started_at=start, last_seen_at=start,
            landing_path=f"/portfolio/{landing[1]}/" if landing else "/",
            referrer_domain="" if channel == "direct" else f"{source}.com",
            channel=channel, source=source, device=device,
            browser="Chrome" if device != "desktop" or rng.random() < 0.7 else "Safari",
            country=pick(rng, COUNTRIES), is_demo=True,
            utm_campaign="harvest-2026" if source == "instagram" and rng.random() < 0.3 else "",
        )  # fmt: skip
        ev, clock = [], start

        def add(kind, path="", content=("", None), **value):
            nonlocal clock
            clock += timedelta(seconds=rng.randint(4, 70))
            ev.append(Event(
                type=kind, created_at=clock, session=session, visitor=session.visitor, path=path,
                content_type=content[0], object_id=content[1], channel=channel, source=source,
                device=device, country=session.country, value=value, is_demo=True,
            ))  # fmt: skip

        pages = 1 + min(int(rng.expovariate(0.45)), 9) + (3 if converts else 0)
        engaged = 0
        if landing:
            add("page_view", session.landing_path, ("project", landing[0]))
        else:
            add("page_view", "/")
            for pos, project in enumerate(rng.sample(projects, min(3, len(projects)))):
                add("impression", "/", ("project", project[0]), list="home_featured", position=pos)
        for _ in range(pages - 1):
            if rng.random() < 0.55:
                project = rng.choice(projects)
                if rng.random() < 0.5:
                    add("card_click", "/portfolio/", ("project", project[0]), list="portfolio")
                add("page_view", f"/portfolio/{project[1]}/", ("project", project[0]))
                if rng.random() < 0.4:
                    add("video_play", f"/portfolio/{project[1]}/", ("project", project[0]))
                    if rng.random() < 0.45:
                        add("video_complete", f"/portfolio/{project[1]}/", ("project", project[0]))
                if rng.random() < 0.3:
                    add("gallery_open", f"/portfolio/{project[1]}/", ("project", project[0]))
            else:
                service = rng.choice(services)
                add("page_view", f"/services/{service[1]}/", ("service", service[0]))
            if rng.random() < 0.6:
                add("scroll_depth", percent=rng.choice([25, 50, 75, 100]))
            seconds = rng.randint(8, 90)
            engaged += seconds
            add("engaged_time", seconds=seconds)
        if rng.random() < 0.18:
            add("cta_click", label=rng.choice(CTAS), location="hero")
        if rng.random() < 0.08:
            add("filter_used", "/portfolio/", filter="service", value=rng.choice(services)[1])
        if rng.random() < 0.06 + (0.1 if source == "whatsapp" else 0):
            add("outbound_click", target=pick(rng, OUTBOUND))
        wants_form = converts or rng.random() < 0.08
        if wants_form:
            add("page_view", "/book/")
            add("form_view", "/book/", form="booking")
            if converts or rng.random() < 0.6:
                add("form_start", "/book/", form="booking")
                # Most people who give up do it at the budget question.
                weights = [2, 2, 3, 2, 2, 10, 2]
                stop = len(FIELDS) if converts else rng.choices(range(1, 8), weights=weights)[0]
                for field in FIELDS[:stop]:
                    if field == "phone" and rng.random() < 0.25:
                        add("form_error", "/book/", form="booking", field="phone", rule="invalid")
                    add("field_completed", "/book/", form="booking", field=field)
                if converts:
                    add("form_submit", "/book/", form="booking")
                else:
                    add("form_abandon", "/book/", form="booking", last_field=FIELDS[stop])
        session.page_views = sum(1 for e in ev if e.type == "page_view")
        session.interactions = sum(1 for e in ev if e.type in INTERACTIONS)
        session.engaged_seconds = engaged
        session.last_seen_at = clock
        session.converted = converts
        viewed = list(
            {(e.content_type, e.object_id) for e in ev if e.type == "page_view" and e.content_type}
        )
        return {"session": session, "events": ev, "enquiry": converts, "viewed": viewed}

    def enquiry(self, rng, visit, services, bands):
        s = visit["session"]
        viewed_services = [i for t, i in visit["viewed"] if t == "service"]
        service_id = rng.choice(viewed_services) if viewed_services else rng.choice(services)[0]
        band = rng.choice(bands) if bands else None
        age = (timezone.now() - s.last_seen_at).days
        if age > 10:
            weights = [0, 1, 3, 3, 4, 2]
        elif age > 3:
            weights = [1, 4, 3, 2, 0, 0]
        else:
            weights = [6, 2, 1, 0, 0, 0]
        status = rng.choices(
            ["new", "in_progress", "quoted", "booked", "completed", "closed"], weights=weights
        )[0]
        e = Enquiry.objects.create(
            kind="booking", name=f"{rng.choice(NAMES)} (demo)",
            email=f"demo{rng.randrange(10**6)}@example.test",
            service_id=service_id, location=rng.choice(PLACES), consent=True, is_demo=True,
            preferred_date=s.started_at.date() + timedelta(days=rng.randint(7, 75)),
            budget=band, budget_label=band.label if band else "",
            budget_version=band.range_set.name if band else "",
            description="Demo enquiry generated for the analytics walkthrough.", status=status,
        )  # fmt: skip
        Enquiry.objects.filter(pk=e.pk).update(created_at=s.last_seen_at, updated_at=s.last_seen_at)
        EnquiryAttribution.objects.create(
            enquiry=e, session=s, first_channel=s.channel, first_source=s.source,
            last_channel=s.channel, last_source=s.source, last_campaign=s.utm_campaign,
            landing_path=s.landing_path, device=s.device, country=s.country,
            pages_viewed=s.page_views, viewed=[{"type": t, "id": i} for t, i in visit["viewed"]],
        )  # fmt: skip
        if status in ("quoted", "booked", "completed", "closed"):
            from apps.customers.models import Quote

            amount = Decimal(rng.choice([3500, 6000, 9500, 12500, 18500, 26000, 42000]))
            Quote.objects.create(
                enquiry=e, amount=amount, description="Demo quote.",
                valid_until=s.started_at.date() + timedelta(days=30),
                status={"quoted": "sent", "closed": "declined"}.get(status, "accepted"),
            )  # fmt: skip
