"""Load the frontend team's demo content (demo_content/frontend/) into the database.

The frontend was designed against these fixtures and photos, so seeding from them makes the
real site look exactly as designed. Rows are created only when missing, so dashboard edits
survive restarts. Every row is flagged is_demo and can be removed with seed_demo --flush-demo.
"""

import json
from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.blog.models import Post
from apps.clients.models import Client, Testimonial
from apps.common.models import HomePage
from apps.media_library import uploads
from apps.media_library.images import process_image
from apps.media_library.models import MediaAsset, Video
from apps.pages.models import Page
from apps.portfolio.models import Project, ProjectImage, ProjectVideo
from apps.services.models import Service


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


ROOT = Path(settings.BASE_DIR) / "demo_content" / "frontend"
TAG = "frontend-demo:"  # MediaAsset.title prefix, so photos are created once


class Importer:
    def __init__(self, root: Path = ROOT):
        self.root = root
        self.photos = load(root / "_photos.json")
        self.assets: dict[str, MediaAsset] = {}
        self.videos: dict[str, Video] = {}
        self.now = timezone.now()
        # First import on this database: replace the built-in demo set with this one.
        self.first_run = not MediaAsset.objects.filter(title__startswith=TAG).exists()

    # --- media -------------------------------------------------------------------------
    def asset(self, ref):
        if not (isinstance(ref, str) and ref.startswith("@photo:")):
            return None
        key = ref[7:]
        if key in self.assets:
            return self.assets[key]
        meta = self.photos.get(key)
        path = self.root / "photos" / f"{key}.webp"
        if not meta or not path.exists():
            return None
        found = MediaAsset.objects.filter(title=TAG + key).first()
        if found is None:
            name = default_storage.save(uploads.new_key("webp"), ContentFile(path.read_bytes()))
            found = MediaAsset.objects.create(
                kind=MediaAsset.Kind.IMAGE,
                file=name,
                file_size=path.stat().st_size,
                mime_type="image/webp",
                title=TAG + key,
                alt_text=meta.get("alt", "")[:300],
                is_demo=True,
            )
            process_image(found)
            if focal := meta.get("focal_point"):
                found.focal_x, found.focal_y = focal.get("x"), focal.get("y")
                found.save(update_fields=["focal_x", "focal_y"])
        self.assets[key] = found
        return found

    def video(self, obj):
        if not isinstance(obj, dict) or not obj.get("url"):
            return None
        key = obj["url"] + "|" + obj.get("title", "")
        if key not in self.videos:
            self.videos[key], _ = Video.objects.get_or_create(
                title=obj.get("title", "Demo film")[:200],
                url=obj["url"],
                defaults=dict(
                    provider="file",
                    embed_url=obj.get("embed_url") or obj["url"],
                    poster=self.asset(obj.get("poster")),
                    duration_seconds=obj.get("duration_seconds"),
                    is_demo=True,
                ),
            )
        return self.videos[key]

    def blocks(self, raw):
        out = []
        for block in raw or []:
            kind, value = block.get("type"), block.get("value")
            if kind == "image":
                img = self.asset(value.get("image") if isinstance(value, dict) else None)
                if not img:
                    continue
                value = {"image": img.pk, "caption": value.get("caption", "")}
            elif kind == "gallery":
                ids = [a.pk for a in map(self.asset, (value or {}).get("images", [])) if a]
                if not ids:
                    continue
                value = {"images": ids}
            elif kind == "video":
                vid = self.video(value)
                if not vid:
                    continue  # "@video:name" refs resolve to nothing in the fixtures too
                value = {"video": vid.pk}
            out.append({"id": block.get("id"), "type": kind, "value": value})
        return out

    def published(self, raw=None):
        when = parse_datetime(raw) if isinstance(raw, str) else None
        return dict(status="published", published_at=when or self.now, is_demo=True)

    # --- content -----------------------------------------------------------------------
    def run(self):
        home = load(self.root / "home.json")
        if self.first_run:
            self.clear_builtin_demo()
        featured_services = [s["slug"] for s in home.get("featured_services", [])]
        featured_projects = [p["slug"] for p in home.get("featured_projects", [])]
        services = self.services(featured_services)
        clients = self.clients()
        projects = self.projects(services, clients, featured_projects)
        self.testimonials(clients, projects)
        self.posts(services)
        self.about()
        self.showreel()
        self.home(home)
        return {
            "services": len(services),
            "projects": len(projects),
            "photos": len(self.assets),
            "videos": len(self.videos),
        }

    def services(self, featured):
        out = {}
        for i, short in enumerate(load(self.root / "services.json")):
            data = load(self.root / "services" / f"{short['slug']}.json") or short
            obj = Service.objects.filter(slug=data["slug"]).first()
            if obj is None:
                obj = Service.objects.create(
                    slug=data["slug"], title=data["title"], summary=data.get("summary", "")[:300],
                    cover=self.asset(data.get("cover")), body=self.blocks(data.get("body")),
                    order=i, is_featured=data["slug"] in featured,
                    featured_order=featured.index(data["slug"]) if data["slug"] in featured else 0,
                    **self.published(),
                )  # fmt: skip
            out[obj.slug] = obj
        return out

    def clients(self):
        out = {}
        for i, row in enumerate(load(self.root / "clients.json").get("clients", [])):
            out[row["name"]], _ = Client.objects.get_or_create(
                name=row["name"],
                defaults=dict(sector=row.get("sector") or "", order=i, is_demo=True),
            )
        return out

    def projects(self, services, clients, featured):
        out = {}
        for short in load(self.root / "projects.json"):
            data = load(self.root / "projects" / f"{short['slug']}.json") or short
            obj = Project.objects.filter(slug=data["slug"]).first()
            if obj is None:
                client = (data.get("client") or {}).get("name")
                obj = Project.objects.create(
                    slug=data["slug"], title=data["title"],
                    client=clients.get(client) if client else None,
                    client_name_override="" if client else (data.get("client_name") or ""),
                    medium=data.get("medium") or "mixed", year=data.get("year"),
                    location=data.get("location") or "", summary=data.get("summary") or "",
                    cover=self.asset(data.get("cover")), body=self.blocks(data.get("body")),
                    credits=data.get("credits") or [],
                    is_featured=data["slug"] in featured,
                    featured_order=featured.index(data["slug"]) if data["slug"] in featured else 0,
                    **self.published(),
                )  # fmt: skip
                obj.services.set(
                    [services[s["slug"]] for s in data.get("services", []) if s["slug"] in services]
                )
                for order, ref in enumerate(data.get("gallery") or []):
                    if asset := self.asset(ref):
                        ProjectImage.objects.create(project=obj, asset=asset, order=order)
                for order, ref in enumerate(data.get("videos") or []):
                    if vid := self.video(ref):
                        ProjectVideo.objects.create(project=obj, video=vid, order=order)
            out[obj.slug] = obj
        return out

    def testimonials(self, clients, projects):
        rows = load(self.root / "clients.json").get("testimonials", [])
        for i, row in enumerate(rows):
            name = row["author_name"]
            if not name.endswith("(demo)"):
                name = f"{name} (demo)"  # fictional people are always labelled
            existing = Testimonial.objects.filter(author_name=name).first()
            if existing is not None:
                if existing.photo_id is None and row.get("photo"):
                    existing.photo = self.asset(row["photo"])  # backfill a portrait added later
                    existing.save(update_fields=["photo"])
                continue
            company = row.get("company") or ""
            Testimonial.objects.create(
                quote=row["quote"], author_name=name, author_role=row.get("author_role") or "",
                company=company, client=clients.get(company), photo=self.asset(row.get("photo")),
                project=projects.get(row.get("project_slug")), is_featured=True, order=i,
                **self.published(),
            )  # fmt: skip

    def posts(self, services):
        for short in load(self.root / "posts.json"):
            data = load(self.root / "posts" / f"{short['slug']}.json") or short
            if Post.objects.filter(slug=data["slug"]).exists():
                continue
            Post.objects.create(
                slug=data["slug"], title=data["title"], excerpt=data.get("excerpt", "")[:300],
                cover=self.asset(data.get("cover")), body=self.blocks(data.get("body")),
                author_name=data.get("author_name") or "Bezaleel team",
                **self.published(data.get("published_at")),
            )  # fmt: skip

    def about(self):
        data = load(self.root / "pages" / "about.json")
        if not data:
            return
        fields = dict(
            title=data["title"], intro=data.get("intro", ""),
            body=self.blocks(data.get("body")), **self.published(),
        )  # fmt: skip
        page = Page.objects.filter(path=data["path"]).first()
        if page is None:
            Page.objects.create(path=data["path"], **fields)
        elif self.first_run and page.is_demo:
            Page.objects.filter(pk=page.pk).update(**fields)  # menus keep pointing at it

    def showreel(self):
        reel = load(self.root / "showreel.json")
        items = [v for v in reel if isinstance(v, dict)] if isinstance(reel, list) else []
        if Video.objects.filter(is_showreel=True).exists():
            return
        for order, item in enumerate(items):
            if vid := self.video(item):
                vid.is_showreel, vid.showreel_order = True, order
                vid.is_main_showreel = order == 0
                vid.save(update_fields=["is_showreel", "showreel_order", "is_main_showreel"])

    def home(self, data):
        home = HomePage.load()
        hero, heads = data.get("hero") or {}, data.get("headings") or {}
        if self.first_run or home.hero_poster_id is None:
            home.hero_poster = self.asset("@photo:gimbal")
        if not home.hero_video_id and Video.objects.filter(is_main_showreel=True).exists():
            home.hero_video = Video.objects.filter(is_main_showreel=True).first()
        for field, value in {
            "hero_heading": hero.get("heading"),
            "hero_subheading": hero.get("subheading"),
            "services_heading": heads.get("services"),
            "services_intro": heads.get("services_intro"),
            "work_heading": heads.get("work"),
            "clients_heading": heads.get("clients"),
            "testimonials_heading": heads.get("testimonials"),
            "journal_heading": heads.get("journal"),
            "booking_cta_heading": heads.get("booking_cta"),
            "booking_cta_text": heads.get("booking_cta_text"),
        }.items():
            if value and (self.first_run or not getattr(home, field)):
                setattr(home, field, value)
        home.save()

    def clear_builtin_demo(self):
        """Remove seed_demo's own demo content that this set replaces (never real content)."""
        slugs = lambda name: {r["slug"] for r in load(self.root / name) or []}  # noqa: E731
        clients = {c["name"] for c in (load(self.root / "clients.json") or {}).get("clients", [])}
        Testimonial.objects.filter(is_demo=True).delete()
        Project.objects.filter(is_demo=True).exclude(slug__in=slugs("projects.json")).delete()
        Post.objects.filter(is_demo=True).exclude(slug__in=slugs("posts.json")).delete()
        Service.objects.filter(is_demo=True).exclude(slug__in=slugs("services.json")).delete()
        Client.objects.filter(is_demo=True).exclude(name__in=clients).delete()
