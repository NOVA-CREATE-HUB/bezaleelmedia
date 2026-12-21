# Data model reference

Contents: 1. Core mixins and workflow · 2. Site-wide content · 3. Media library · 4. Block bodies · 5. Content models · 6. Enquiries · 7. ActivityLog · 8. Seed data · 9. Gotchas

These are target shapes. If you rename anything, update `public-api.md` / `dashboard-api.md` and tell the frontend partner.

## 1. Core mixins and workflow (`apps/common/models.py`)

```python
from django.conf import settings
from django.db import models
from django.utils import timezone


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class PublishableQuerySet(models.QuerySet):
    def published(self):
        return self.filter(status="published", published_at__lte=timezone.now())


class Publishable(TimeStamped):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        IN_REVIEW = "in_review", "In review"
        PUBLISHED = "published", "Published"

    status = models.CharField(max_length=12, choices=Status.choices,
                              default=Status.DRAFT, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="+")

    objects = PublishableQuerySet.as_manager()

    class Meta:
        abstract = True


class SEOFields(models.Model):
    seo_title = models.CharField(max_length=70, blank=True)
    seo_description = models.CharField(max_length=160, blank=True)
    share_image = models.ForeignKey("media_library.MediaAsset", null=True, blank=True,
                                    on_delete=models.SET_NULL, related_name="+")

    class Meta:
        abstract = True
```

Serialised as `"seo": {"title", "description", "share_image"}`. Empty values fall back to the defaults in `SiteSettings`, and **the backend does that fallback**, so the frontend always gets a complete block.

**Workflow transitions.** These are service functions in `apps/common/workflow.py`, never raw status edits from a serializer:

| Action | From | To | Who |
|---|---|---|---|
| `submit` | draft | in_review | Editor+ |
| `publish` | draft, in_review | published (`published_at = now` if empty) | Publisher+ |
| `unpublish` | published | draft (keeps `published_at`) | Publisher+ |
| `reject` | in_review | draft (with a note in ActivityLog) | Publisher+ |

Each transition checks the role, validates required fields for going live (cover image, summary, alt text present), saves and writes an ActivityLog entry. An invalid transition raises a `400` with a human message, such as "Only drafts or items in review can be published."

**Editing published content (hackathon trade-off, stated honestly).** There's one row per item, with no separate draft copy of live content. So Editors may edit only `draft` / `in_review` items. A Publisher may edit a published item directly, and the change goes live on save. A full draft/live revision system (like Wagtail's) is out of scope for a day. Say so in `docs/CMS_GUIDE.md` rather than letting judges discover it.

**Permissions.** These are custom global permissions declared on `SiteSettings.Meta.permissions`, assigned to groups by `setup_roles`:
`publish_content`, `manage_settings`, `manage_menus`, `manage_users`, `export_enquiries`, `view_activity`. Check them as `user.has_perm("core.publish_content")`. Use one permission per capability, not one per model: per-model codenames collide in `has_perm("app.publish")` checks.

## 2. Site-wide content (`apps/common`)

**SiteSettings** (singleton: `save()` forces `pk=1`; `load()` → `get_or_create(pk=1)`)
- `site_name`, `tagline`
- `logo`, `logo_dark`, `favicon` → FK MediaAsset (SET_NULL)
- `contact_email`, `contact_phone`, `whatsapp_number`, `address`, `map_url`
- `instagram_url`, `youtube_url`, `facebook_url`, `x_url`, `tiktok_url`, `linkedin_url`, `vimeo_url`
- `default_seo_title`, `default_seo_description`, `default_share_image`
- `booking_intro`, `enquiry_notification_emails`

**Menu / MenuItem**
- `Menu`: `location` (unique: `main`, `footer`), `name`
- `MenuItem`: `menu` FK, `parent` FK self (null; one level of nesting), `label`, `page` FK Page (null), `url` (for custom or external paths), `open_in_new_tab`, `order`
- `clean()`: exactly one of `page` / `url`. Serialised as `href` (`page.path` when set).
- The dashboard replaces a whole menu tree in one PUT, inside a transaction (see `dashboard-api.md`).

**HomePage** (singleton)
- Hero: `hero_heading`, `hero_subheading`, `hero_video` FK Video (null), `hero_poster` FK MediaAsset, `hero_cta_label`, `hero_cta_url`, `hero_secondary_cta_label`, `hero_secondary_cta_url`
- Editable section headings and intros: `services_heading`, `services_intro`, `work_heading`, `work_intro`, `clients_heading`, `testimonials_heading`, `journal_heading`, `booking_cta_heading`, `booking_cta_text`
- `SEOFields`
- Featured items are flags on the content (`is_featured` + `featured_order`), set from each item.

## 3. Media library (`apps/media_library`)

**Collection:** `name`, `slug`

**MediaAsset (TimeStamped)**
- `kind`: `image` | `document` (video *files* are rare; hero loops only, as `kind="video"` with a 60 MB cap)
- `file` (FileField; in prod the key is created by the presigned upload)
- `title`, `alt_text`, `is_decorative`, `caption`, `credit`, `licence`, `collection` FK (null), `tags` (comma-separated CharField)
- `width`, `height`, `focal_x`, `focal_y` (FloatField 0–1, null), `renditions` JSONField (dict width → storage key), `placeholder` (TextField: data URI), `file_size`, `mime_type`
- `is_demo`, `uploaded_by`
- Validation: an image that's not decorative must have alt text ("Alt text is required so screen-reader users understand the image."). Extension, MIME type and size are checked against the limits table.

**Renditions + placeholder** (`apps/media_library/images.py`):

```python
import base64, io, os
from django.core.files.base import ContentFile
from PIL import Image, ImageOps

RENDITION_WIDTHS = (480, 800, 1200, 1600, 2400)

def process_image(asset):
    storage = asset.file.storage
    with storage.open(asset.file.name, "rb") as fh:
        img = ImageOps.exif_transpose(Image.open(fh))
        img.load()
    width, height = img.size
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
    base, _ = os.path.splitext(asset.file.name)
    renditions = {}
    for w in RENDITION_WIDTHS:
        if w > width:
            continue
        copy = img.copy()
        copy.thumbnail((w, 100_000))
        buf = io.BytesIO()
        copy.save(buf, "WEBP", quality=80, method=6)
        renditions[str(w)] = storage.save(f"{base}_{w}.webp", ContentFile(buf.getvalue()))
    if not renditions:  # small image: one WebP at its own width
        buf = io.BytesIO(); img.save(buf, "WEBP", quality=82)
        renditions[str(width)] = storage.save(f"{base}_{width}.webp", ContentFile(buf.getvalue()))
    tiny = img.copy(); tiny.thumbnail((24, 24))
    buf = io.BytesIO(); tiny.save(buf, "WEBP", quality=40)
    placeholder = "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()
    type(asset).objects.filter(pk=asset.pk).update(
        width=width, height=height, renditions=renditions, placeholder=placeholder)
```

Run this synchronously in the "confirm upload" request. A 4000px JPEG takes about 1–2 seconds, which is acceptable and avoids needing a task queue. Use `.update()` so you don't re-trigger `save()`.

**Video (TimeStamped)**: reusable, for the showreel and project videos
- `title`, `provider` (`youtube` | `vimeo` | `file`), `url`, `file` FK MediaAsset (null, for `file`), `poster` FK MediaAsset, `duration_seconds`, `is_showreel`, `showreel_order`, `is_main_showreel` (saving one clears the others), `is_demo`
- `provider` and the embed ID are parsed from `url` in `clean()`. `embed_url` uses `youtube-nocookie.com/embed/<id>` or `player.vimeo.com/video/<id>`. Reject unknown hosts with a human message.

## 4. Block bodies (`apps/common/blocks.py`)

Pages, services, projects and posts store `body = JSONField(default=list)`, a list of `{id, type, value}`. The DB stores **references** (image IDs). The public serializer **expands** them into full Image/Video objects.

| type | stored `value` | public `value` |
|---|---|---|
| `heading` | `{text, level: 2-4}` | same |
| `rich_text` | sanitised HTML string | same |
| `image` | `{image: <asset id>, caption}` | `{image: Image, caption}` |
| `gallery` | `{images: [ids]}` | `{images: [Image]}` |
| `video` | `{video: <video id>}` | Video |
| `quote` | `{text, attribution}` | same |
| `credits` | `[{role, name}]` | same |

Validate on write with one small serializer per block type, dispatched on `type`:
- Unknown types → `400`
- `id` missing → generate `uuid4().hex[:8]`
- `rich_text` → `nh3.clean(html, tags={...allowed...}, link_rel="noopener noreferrer")`
- Referenced asset/video IDs must exist

On read, batch-load all referenced IDs in one query per model (collect them first, then `in_bulk`) to avoid N+1. A deleted asset → drop that block from the public output rather than crash.

## 5. Content models

All are `Publishable` + `SEOFields` with `slug = SlugField(unique=True)` (auto-slugified in `save()` when blank) unless noted.

**Service** (`apps/services`): `title`, `slug`, `summary` (≤300), `cover` FK MediaAsset, `body` (blocks), `order`, `is_featured`, `featured_order`. Seed the 8 core areas from the brief.

**Project** (`apps/portfolio`): the case study
- `title`, `slug`, `client` FK Client (null), `client_name_override`, `services` M2M Service, `medium` (`photo` | `video` | `mixed`), `year`, `location`, `summary`, `cover` FK MediaAsset, `body` (blocks), `credits` JSONField `[{role, name}]`, `testimonial` FK Testimonial (null), `is_featured`, `featured_order`
- **ProjectImage**: `project`, `asset`, `caption`, `order` (the gallery)
- **ProjectVideo**: `project`, `video`, `order`
- Related projects are computed: same services, excluding self, published, newest 3.

**Client (TimeStamped)** (`apps/clients`): `name`, `logo` FK MediaAsset, `website`, `sector`, `show_logo`, `order`, `is_demo`

**Testimonial** (`apps/clients`, Publishable): `quote`, `author_name`, `author_role`, `company` (text), `client` FK (null), `project` FK (null), `photo` FK MediaAsset (null), `is_featured`, `order`

**Page** (`apps/pages`): `title`, `path` (unique, e.g. `/about/`, normalised with leading and trailing slash), `intro`, `body` (blocks), `show_in_menus`. Reserve paths the frontend owns (`/`, `/portfolio/`, `/services/`, `/journal/`, `/book/`, `/dashboard/`, `/preview/`) and reject them on save.

**Post** (`apps/blog`): `title`, `slug`, `excerpt`, `cover`, `body` (blocks), `author_name`, `reading_minutes` (computed from rich_text word count ÷ 200, minimum 1), `is_featured`

## 6. Enquiries (`apps/enquiries`)

**BudgetRange**: `label` ("GH₵ 5,000 – 15,000"; bands agreed with the partner and client), `order`, `is_active`

**Enquiry (TimeStamped)**: one model for Book a Project and Contact
- `kind`: `booking` | `contact`
- `name` (≤120), `email`, `phone` (blank), `service` FK Service (SET_NULL), `preferred_date` (null), `location` (≤200, blank), `budget` FK BudgetRange (SET_NULL, null), `description` (20–3000), `consent`
- Staff: `status` (`new`, `in_progress`, `quoted`, `booked`, `closed`, `spam`), `assigned_to` FK User (null), `internal_notes`
- `client_ip` (GenericIPAddressField, null): the forwarded visitor IP, for abuse review only. Mention it in the privacy note, and don't export it.
- `reference` (CharField, unique): set in `save()` once the pk exists → `f"BZL-{created_at.year}-{pk:04d}"`
- Booking requires `service` and `budget`. Contact requires neither. Both require name, email, description and consent.

## 7. ActivityLog (`apps/common`)

`actor` FK User (null), `action` (`created`, `updated`, `submitted`, `published`, `unpublished`, `rejected`, `deleted`, `exported`, `logged_in`, `uploaded`), `content_type` FK ContentType (null), `object_id`, `object_label`, `note`, `created_at`. Write it from the dashboard views and workflow functions (explicit calls, not signals), so seed scripts don't flood it.

## 8. Seed data (`apps/common/management/commands/seed_demo.py`)

- **Deterministic.** Fixed slugs, fixed `published_at` dates, no randomness, `update_or_create` keyed on slug or path. The partner's Playwright tests assert on this data, so changing seeded titles breaks their suite. Treat seed changes like API changes.
- Contents: SiteSettings, `main` + `footer` menus, HomePage headings, 8 services with specific copy, 9 projects (3 per `medium`, spread across services, 3 featured), 1 main showreel + 2 reels, 6 clients, 4 testimonials, 3 posts, an About page, budget ranges, plus 1 draft and 1 in-review project (for the workflow demo).
- Every seeded content row: `is_demo=True`. Testimonials and clients: **fictional names only**.
- Media: small optimised files committed under `Bezaleel-Media-Backend/seed_media/` (the team's own or permissively licensed, each source listed in `docs/THIRD_PARTY.md`). The seed copies them into storage and calls `process_image`. It never downloads at seed time.
- `--flush-demo` deletes `is_demo=True` rows so real content can replace them.

## 9. Gotchas

- **Querysets built at import time freeze `timezone.now()`.** `queryset=Service.objects.published()` on a serializer field evaluates once. Use `Service.objects.filter(status="published")` there.
- Prefer `on_delete=SET_NULL` for MediaAsset FKs, and have the dashboard's delete endpoint return `409` listing usages, so an editor can't silently break pages.
- Block bodies reference asset IDs that FK constraints don't protect. The usages check must also scan `body` JSON (`body__contains=[{"value": {"image": id}}]` doesn't work reliably across DBs, so do it in Python over the candidate rows).
- Commit migrations with the model change they belong to.
