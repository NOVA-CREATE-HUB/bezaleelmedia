"""Demo content that reads like Bezaleel, so the site and dashboard are never empty.

Deterministic and idempotent: fixed titles, slugs and dates, and running it twice changes
nothing. Every row is flagged is_demo. Clients, people and quotes are fictional and labelled
"(demo)": no real person or company is quoted.

Images and showreel videos are left empty on purpose. The frontend team supplies licensed
Bezaleel media and attaches it in the dashboard (see docs/THIRD_PARTY.md).
"""

import json
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.blog.models import Post
from apps.clients.models import Client, Testimonial
from apps.common.models import HomePage, Menu, MenuItem, SiteSettings
from apps.enquiries.models import BudgetRange, BudgetRangeSet
from apps.pages.models import Page
from apps.portfolio.models import Project
from apps.services.models import Service

ANCHOR = date(2026, 1, 15)  # fixed so publish dates never move between runs


def at(days_before: int) -> datetime:
    return timezone.make_aware(datetime.combine(ANCHOR - timedelta(days=days_before), time(10)))


def text(*paragraphs, key="t"):
    return [
        {"id": f"{key}{i}", "type": "rich_text", "value": f"<p>{p}</p>"}
        for i, p in enumerate(paragraphs, 1)
    ]


SERVICES = [
    (
        "videography-cinematography",
        "Videography & Cinematography",
        "Commercials, music videos and brand films shot on cinema cameras with a full crew.",
        (
            "We plan every shot with you before a camera rolls: treatment, shot list, location "
            "recce and call sheet.",
            "On the day we bring cinema cameras, lighting and sound, and "
            "in the edit we grade, mix and deliver for every screen your audience uses.",
        ),
    ),
    (
        "photography",
        "Photography",
        "Editorial, corporate and event photography with edited galleries in days, not weeks.",
        (
            "Portraits for leadership teams, product catalogues, launches and conferences.",
            "Every gallery is colour-corrected, culled and delivered online, ready for print "
            "and social.",
        ),
    ),
    (
        "live-streaming",
        "Live Streaming",
        "Multi-camera live streams for conventions, church services, launches and concerts.",
        (
            "We have streamed three-night conventions to YouTube and Facebook at once, with "
            "lower thirds, scripture overlays and a recorded master for replay.",
            "A dedicated engineer tests the venue's connection before the event and runs a "
            "bonded backup line on the night.",
        ),
    ),
    (
        "documentaries",
        "Documentaries",
        "Long-form stories researched, filmed and edited in-house, from first interview "
        "to premiere.",
        (
            "We research with you, find the voices that carry the story, and film over days or "
            "months.",
            "The edit is built in drafts you review, so the finished film says what "
            "you meant it to say.",
        ),
    ),
    (
        "commercial-corporate",
        "Commercial & Corporate",
        "Adverts, explainers, annual-report films and internal communications for organisations.",
        (
            "Short films that explain what you do and why it matters, sized for TV, cinema "
            "screens and social feeds.",
        ),
    ),
    (
        "consultancy",
        "Consultancy",
        "Creative direction and media strategy before you spend on production.",
        (
            "We review your audience, channels and budget, then plan the content that will "
            "actually move them.",
        ),
    ),
    (
        "celebrity-political-branding",
        "Celebrity & Political Branding",
        "Image building and campaign content for public figures, run with discretion.",
        (
            "Portrait sessions, rally coverage, manifesto films and a steady stream of social "
            "content through a campaign season.",
        ),
    ),
    (
        "event-coverage",
        "Event Coverage",
        "Weddings, conferences, concerts and launches captured end to end.",
        (
            "Photo and video teams working together, with a same-day highlight edit when you "
            "need one.",
        ),
    ),
]

CLIENTS = [
    ("Harvest Chapel International (demo)", "Faith"),
    ("Coastline Breweries (demo)", "Food and drink"),
    ("Akoma Fashion House (demo)", "Fashion"),
    ("Volta Development Trust (demo)", "Non-profit"),
    ("Northgate Polytechnic (demo)", "Education"),
    ("Kumasi Arts Collective (demo)", "Arts"),
]

PROJECTS = [  # slug, title, client, services, medium, location, summary, featured
    (
        "harvest-convention-2026",
        "Harvest Convention 2026 (demo)",
        0,
        ["live-streaming"],
        "video",
        "Accra International Conference Centre",
        "Three nights streamed live on four cameras to YouTube and Facebook, with a recorded "
        "master edited for replay the next morning.",
        True,
    ),
    (
        "kente-heritage-campaign",
        "Kente Heritage Campaign (demo)",
        2,
        ["photography"],
        "photo",
        "Bonwire, Ashanti Region",
        "A lookbook and campaign shoot in the weaving village where the fabric is made, "
        "featuring the weavers alongside the models.",
        True,
    ),
    (
        "voices-of-jamestown",
        "Voices of Jamestown (demo)",
        3,
        ["documentaries"],
        "mixed",
        "Jamestown, Accra",
        "A 22-minute documentary about the fishing families of Jamestown, filmed over six "
        "weeks of dawns at the harbour.",
        True,
    ),
    (
        "coastline-summer-advert",
        "Coastline Summer Advert (demo)",
        1,
        ["commercial-corporate", "videography-cinematography"],
        "video",
        "Labadi Beach, Accra",
        "A 30-second TV spot and three social cut-downs, shot over two days at golden hour.",
        True,
    ),
    (
        "northgate-graduation-2025",
        "Northgate Graduation 2025 (demo)",
        4,
        ["event-coverage", "photography"],
        "mixed",
        "Ho",
        "Full ceremony coverage, 1,400 graduate portraits delivered the same week, and a "
        "highlight film for the school's channels.",
        False,
    ),
    (
        "kumasi-arts-night",
        "Kumasi Arts Night (demo)",
        5,
        ["event-coverage"],
        "photo",
        "Kumasi",
        "An evening of spoken word, highlife and live painting, photographed for the "
        "collective's festival programme.",
        False,
    ),
]

TESTIMONIALS = [
    (
        "They made our convention feel like a broadcast. Members abroad told us it was like "
        "sitting in the hall.",
        "Rev. Kwesi Addo (demo)",
        "Media director",
        0,
        0,
    ),
    (
        "The campaign photos sold the collection before it reached the shops.",
        "Adjoa Boateng (demo)",
        "Creative lead",
        2,
        1,
    ),
    (
        "Patient, thorough and moving. The documentary gave our community a voice.",
        "Yaw Ofori (demo)",
        "Programme manager",
        3,
        2,
    ),
]

POSTS = [
    (
        "lighting-a-convention-stage",
        "How we light a convention stage for a live stream",
        "guides",
        "lighting, live streaming, church",
        "Four lessons from streaming a 3,000-seat hall without washing out the choir.",
        (
            "Church halls are lit for the people in the room, not for cameras. Before the first "
            "night we walk the stage with the media team and mark where each speaker stands.",
            "We add soft key light from the front, keep the choir slightly darker so faces stay "
            "readable, and match colour temperature across every camera so the cut feels "
            "seamless.",
            "The result is a stream that looks like television without blinding "
            "the people in the front row.",
        ),
    ),
    (
        "what-to-ask-before-booking",
        "Five questions to ask before you book a video team",
        "guides",
        "booking, planning",
        "What to settle before the first call, so your quote is accurate and your day "
        "runs on time.",
        (
            "Know what the film is for and where it will be shown. A YouTube sermon and a "
            "cinema advert need very different crews.",
            "Share your date, venue and rough "
            "budget early. It lets us suggest the right size of team rather than the biggest.",
        ),
    ),
    (
        "behind-voices-of-jamestown",
        "Behind the scenes: six weeks of dawns in Jamestown",
        "behind_the_scenes",
        "documentary, Accra",
        "Why we filmed at 5 a.m. for six weeks, and what the fishing families taught us.",
        (
            "The boats come in before sunrise, so we did too. The first week we filmed nothing; "
            "we listened.",
            "By the third week the families were telling us where to stand.",
        ),
    ),
]

BANDS = [(None, 5000), (5000, 15000), (15000, 40000), (40000, 100000), (100000, None)]


class Command(BaseCommand):
    help = "Load demo content (idempotent). --flush-demo removes all demo content instead."

    def add_arguments(self, parser):
        parser.add_argument("--flush-demo", action="store_true")
        parser.add_argument("--source", choices=["builtin", "frontend"], default="builtin",
                            help="frontend: the frontend team's fixtures and photos")  # fmt: skip
        parser.add_argument("--with-analytics", action="store_true",
                            help="Also seed 60 days of demo analytics")  # fmt: skip

    def handle(self, *args, flush_demo, with_analytics, source="builtin", **options):
        call_command("setup_roles", verbosity=0)
        if flush_demo:
            self.flush()
            return
        if source == "frontend":
            from apps.common.frontend_demo import Importer

            with transaction.atomic():
                self.site()
                counts = Importer().run()
                self.privacy()
                self.menus(Page.objects.get(path="/about/"))
                self.bands()
            if with_analytics:
                call_command("seed_analytics", verbosity=options.get("verbosity", 1))
            self.stdout.write(f"Frontend demo content is ready: {counts}.")
            return
        with transaction.atomic():
            self.site()
            services = self.services()
            clients = self.clients()
            projects = self.projects(services, clients)
            self.testimonials(clients, projects)
            about = self.pages()
            self.posts(services)
            self.menus(about)
            self.bands()
        if with_analytics:
            call_command("seed_analytics", verbosity=options.get("verbosity", 1))
        self.stdout.write("Demo content is ready.")

    def flush(self):
        call_command("seed_analytics", flush_demo=True, verbosity=0)
        for model in (Testimonial, Project, Post, Page, Service, Client):
            model.objects.filter(is_demo=True).delete()
        self.stdout.write("Removed demo content.")

    def site(self):
        s = SiteSettings.load()
        defaults = dict(
            tagline="Visual storytelling from Accra",
            contact_email="hello@bezaleelmedia.example",
            contact_phone="+233 24 000 0000",
            whatsapp_number="+233240000000",
            address="East Legon, Accra, Ghana",
            default_seo_title="Bezaleel Media Production",
            default_seo_description=(
                "Cinematic videography, photography and live streaming for brands, "
                "churches, campaigns and the moments that matter."
            ),
            booking_intro="Tell us about your project and we'll reply within one working day.",
        )
        for key, value in defaults.items():
            if not getattr(s, key):  # never overwrite what an admin has typed
                setattr(s, key, value)
        s.save()
        home = HomePage.load()
        for key, value in dict(
            hero_subheading="Cinematic production for brands, ministries, campaigns and the "
            "moments that matter.",
            hero_cta_label="Book a project", hero_cta_url="/book/",
            hero_secondary_cta_label="See our work", hero_secondary_cta_url="/portfolio/",
            services_heading="What we do",
            services_intro="From one-camera interviews to eight-camera live broadcasts.",
            work_heading="Selected work",
            work_intro="A few of the stories we've told with our clients.",
            clients_heading="Trusted by", testimonials_heading="In their words",
            journal_heading="From the journal", booking_cta_heading="Have a story to tell?",
            booking_cta_text="Tell us about it. We reply within one working day.",
        ).items():  # fmt: skip
            if not getattr(home, key):
                setattr(home, key, value)
        home.save()

    def services(self):
        out = {}
        for i, (slug, title, summary, body) in enumerate(SERVICES):
            obj, _ = Service.objects.update_or_create(slug=slug, defaults=dict(
                title=title, summary=summary, body=text(*body, key=f"s{i}"), order=i,
                is_featured=i < 4, featured_order=i, status="published",
                published_at=at(90), is_demo=True,
            ))  # fmt: skip
            out[slug] = obj
        return out

    def clients(self):
        out = []
        for i, (name, sector) in enumerate(CLIENTS):
            obj, _ = Client.objects.update_or_create(
                name=name, defaults=dict(sector=sector, order=i, is_demo=True)
            )
            out.append(obj)
        return out

    def projects(self, services, clients):
        out = []
        for i, (slug, title, client, svc, medium, place, summary, featured) in enumerate(PROJECTS):
            obj, _ = Project.objects.update_or_create(slug=slug, defaults=dict(
                title=title, client=clients[client], medium=medium, year=2025 + (i < 3),
                location=place, summary=summary, body=text(summary, key=f"p{i}"),
                credits=[{"role": "Director", "name": "Bezaleel Media"},
                         {"role": "Client", "name": clients[client].name}],
                is_featured=featured, featured_order=i, status="published",
                published_at=at(60 - i * 7), is_demo=True,
            ))  # fmt: skip
            obj.services.set([services[s] for s in svc])
            out.append(obj)
        # One draft and one waiting for review, so the workflow has something to show.
        for slug, title, status in (
            ("ministry-launch-teaser", "Ministry Launch Teaser (demo draft)", "draft"),
            ("volta-water-project", "Volta Water Project (demo, in review)", "in_review"),
        ):
            obj, _ = Project.objects.update_or_create(slug=slug, defaults=dict(
                title=title, client=clients[3], medium="video", year=2026,
                summary="Work in progress for the publishing workflow demo.",
                status=status, published_at=None, is_demo=True,
            ))  # fmt: skip
            obj.services.set([services["documentaries"]])
        return out

    def testimonials(self, clients, projects):
        for i, (quote, author, role, client, project) in enumerate(TESTIMONIALS):
            Testimonial.objects.update_or_create(author_name=author, defaults=dict(
                quote=quote, author_role=role, company=clients[client].name,
                client=clients[client], project=projects[project], is_featured=True,
                order=i, status="published", published_at=at(30), is_demo=True,
            ))  # fmt: skip

    def pages(self):
        about, _ = Page.objects.update_or_create(path="/about/", defaults=dict(
            title="About Bezaleel Media", status="published", published_at=at(120),
            intro="A creative production house in Accra, telling stories with light and motion.",
            body=text(
                "Bezaleel Media Production films, photographs and streams for brands, "
                "ministries, campaigns and families across Ghana.",
                "Our crew plans every project with you, shoots on cinema equipment and "
                "edits in-house, so the story you start with is the story you get.",
                key="about",
            ),
            is_demo=True,
        ))  # fmt: skip
        self.privacy()
        return about

    # Phrases only earlier seeded notices contain; a page still holding one was never edited.
    SEEDED_PRIVACY = ("measures visits without cookies", "deleted after 90 days")

    def privacy(self):
        """The privacy notice: made once; old seeded wording is replaced, admin edits are kept."""
        source = settings.BASE_DIR / "demo_content" / "privacy.json"
        data = json.loads(source.read_text(encoding="utf-8"))
        page = Page.objects.filter(path="/privacy/").first()
        if page is None:
            Page.objects.create(
                path="/privacy/", title="Privacy", status="published", published_at=at(120),
                show_in_menus=False, intro=data["intro"], body=data["body"], is_demo=True,
            )  # fmt: skip
        elif any(text in json.dumps(page.body) for text in self.SEEDED_PRIVACY):
            page.intro, page.body = data["intro"], data["body"]
            page.save(update_fields=["intro", "body"])

    def posts(self, services):
        for i, (slug, title, category, tags, excerpt, body) in enumerate(POSTS):
            obj, _ = Post.objects.update_or_create(slug=slug, defaults=dict(
                title=title, category=category, tags=tags, excerpt=excerpt,
                body=text(*body, key=f"b{i}"), author_name="The Bezaleel team",
                status="published", published_at=at(20 - i * 6), is_demo=True,
            ))  # fmt: skip
            obj.services.set([services["live-streaming"]] if i == 0 else [])

    def menus(self, about):
        layout = {
            "main": ("Main menu", [("Work", "/portfolio/"), ("Services", "/services/"),
                                   ("Showreel", "/showreel/"), ("About", None),
                                   ("Journal", "/journal/"), ("Contact", "/contact/")]),
            "footer": ("Footer menu", [("Book a project", "/book/"), ("Clients", "/clients/"),
                                       ("About", None), ("Journal", "/journal/")]),
        }  # fmt: skip
        for location, (name, items) in layout.items():
            menu, created = Menu.objects.get_or_create(location=location, defaults={"name": name})
            if not created and menu.items.exists():
                continue  # an admin has edited it: leave it alone
            for i, (label, url) in enumerate(items):
                MenuItem.objects.create(
                    menu=menu, label=label, url=url or "", page=None if url else about, order=i
                )

    def bands(self):
        if BudgetRangeSet.objects.exists():
            return
        rs = BudgetRangeSet.objects.create(
            name="Standard rates 2026", currency="GHS",
            notes="Starting bands. Edit them in Settings → Budget bands.",
        )  # fmt: skip
        for i, (low, high) in enumerate(BANDS):
            BudgetRange.objects.create(
                range_set=rs, order=i,
                min_amount=Decimal(low) if low else None,
                max_amount=Decimal(high) if high else None,
            )  # fmt: skip
        rs.activate()
