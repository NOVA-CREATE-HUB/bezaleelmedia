# Public API contract (shareable with the frontend partner)

Contents: 1. Conventions · 2. Shared shapes · 3. Endpoints · 4. Enquiries · 5. Preview · 6. Implementation patterns

This is the starting point for `Bezaleel-Media-Backend/docs/API.md`. The live authority is `/api/schema/` (the partner generates TypeScript from it) and `/api/docs/`.

## 1. Conventions

- Base `/api/v1/`, JSON only. Called **server-to-server** by the frontend, never from the browser.
- snake_case, exactly as the serializers name fields. No camelCase conversion.
- Published content only. Drafts are reached only via `/preview/`.
- Dates `YYYY-MM-DD`; datetimes ISO 8601. `TIME_ZONE = "Africa/Accra"`, `USE_TZ = True`.
- Lists: DRF page-number pagination `{count, next, previous, results}` with `?page=` and `?page_size=` (max 50).
- Errors: `400` → `{"field": ["Human message."], "non_field_errors": [...]}`; `404` → `{"detail": "..."}`; `429` throttled. **Never a 500** for bad input or missing content.
- Freshness: every public response sends `Cache-Control: no-cache`.
- Every response body that is "page-like" carries `seo` with fallbacks already applied.

## 2. Shared shapes (identical everywhere they appear)

**Image**
```json
{
  "id": 12,
  "alt": "Camera operator filming a wedding procession in Kumasi",
  "width": 4000,
  "height": 2667,
  "focal_point": { "x": 0.42, "y": 0.35 },
  "renditions": [
    { "width": 480, "url": "https://media.example.com/library/2026/12/abc_480.webp" },
    { "width": 800, "url": "…_800.webp" },
    { "width": 1200, "url": "…_1200.webp" },
    { "width": 1600, "url": "…_1600.webp" },
    { "width": 2400, "url": "…_2400.webp" }
  ],
  "placeholder": "data:image/webp;base64,…",
  "caption": "",
  "credit": "Bezaleel Media"
}
```
`focal_point` is `null` when not set. `alt` is `""` only for decorative images. Renditions are ascending by width, and only widths ≤ the original appear. `caption` and `credit` are additive extras.

**Video**
```json
{
  "id": 3,
  "title": "Showreel 2026",
  "provider": "youtube",
  "url": "https://www.youtube.com/watch?v=…",
  "embed_url": "https://www.youtube-nocookie.com/embed/…",
  "poster": { "...Image": "..." },
  "duration_seconds": 94
}
```

**SEO**: `{"title": "…", "description": "…", "share_image": Image | null}`, with defaults from site settings already filled in.

**Blocks**: `[{ "id": "a1", "type": "heading" | "rich_text" | "image" | "gallery" | "video" | "quote" | "credits", "value": … }]`, with values as in `models.md` §4 (public column). The frontend skips unknown types, so new block types are safe to add.

**Refs** used in lists: `ServiceRef {slug, title}`, `ClientRef {name, logo: Image|null}`.

## 3. Endpoints

| Method | Path | Returns |
|---|---|---|
| GET | `/site/` | `{site_name, tagline, logo, logo_dark, favicon, menus: {main: [MenuItem], footer: [MenuItem]}, contact: {email, phone, whatsapp, address, map_url}, social: {instagram, youtube, facebook, x, tiktok, linkedin, vimeo}, seo}` with `MenuItem = {label, href, open_in_new_tab, children: [MenuItem]}` |
| GET | `/home/` | `{hero: {heading, subheading, video: Video|null, poster: Image|null, cta: {label, href}, secondary_cta: {label, href}|null}, headings: {services, services_intro, work, work_intro, clients, testimonials, journal, booking_cta, booking_cta_text}, featured_projects: [ProjectCard], featured_services: [ServiceCard], clients: [Client], testimonials: [Testimonial], latest_posts: [PostCard], seo}` |
| GET | `/pages/?path=/about/` | `{title, path, intro, body: [Block], seo}`. Path is normalised (leading and trailing slash). `404` if not published. |
| GET | `/services/` | `[ServiceCard]` (unpaginated, ordered): `{slug, title, summary, cover}` |
| GET | `/services/{slug}/` | ServiceCard + `{body, projects: [ProjectCard], testimonials: [Testimonial], seo}` |
| GET | `/projects/?service=&medium=&page=` | paginated `[ProjectCard]`: `{slug, title, client: ClientRef|null, client_name, services: [ServiceRef], medium, year, location, cover, is_featured, is_demo}` |
| GET | `/projects/{slug}/` | ProjectCard + `{summary, body, gallery: [Image], videos: [Video], credits: [{role, name}], testimonial: Testimonial|null, related: [ProjectCard], seo}` |
| GET | `/showreel/` | `[Video]` with the main reel first, then by `showreel_order` |
| GET | `/clients/` | `{clients: [Client], testimonials: [Testimonial]}` with `Client = {name, logo, sector, website, is_demo}` and `Testimonial = {quote, author_name, author_role, company, photo, project_slug, is_demo}` |
| GET | `/posts/?page=` | paginated `[PostCard]`: `{slug, title, excerpt, cover, published_at, author_name, reading_minutes, is_demo}` |
| GET | `/posts/{slug}/` | PostCard + `{body, seo}` |
| GET | `/enquiries/options/` | `{services: [ServiceRef], budget_ranges: [{id, label}], booking_intro}` |
| POST | `/enquiries/` | see §4 |
| GET | `/preview/?content_type=&token=` | see §5 |
| GET | `/api/schema/`, `/api/docs/` | OpenAPI and Swagger (outside `/v1/`) |

Filters use real service slugs. An unknown `service` slug returns an empty list, not a `400`. An invalid `medium` value returns a `400` with a human message.

## 4. Enquiries

`POST /enquiries/`. The frontend server must send these headers:
- `X-Frontend-Secret: <FRONTEND_SHARED_SECRET>`
- `X-Client-IP: <visitor ip>`

These drive per-visitor throttling (`security-deploy.md` §2). Without a valid secret the request is still accepted, but it's throttled under the frontend server's own IP.

| Field | Rule |
|---|---|
| `kind` | `booking` (default) or `contact` |
| `name` | required, ≤120 |
| `email` | required, valid |
| `phone` | optional. Ghana format: `0XXXXXXXXX` (10 digits) or `+233XXXXXXXXX`; spaces and dashes are stripped first |
| `service` | slug. Required for `booking`; must be a published service |
| `preferred_date` | optional; not in the past (Africa/Accra date) |
| `location` | optional, ≤200 |
| `budget` | BudgetRange id. Required for `booking`; must be active |
| `description` | required, 20–3000 characters after trimming |
| `consent` | must be `true` |
| `website` | honeypot. If it's filled, return a **201 with a fake reference** and store nothing (or store it as `spam`), so bots learn nothing |

Messages (shown to users verbatim):
- "Please choose the service you're interested in."
- "Preferred date can't be in the past."
- "Enter a Ghana phone number like 0241234567 or +233241234567."
- "Tell us a bit more about the project (at least 20 characters)."
- "Please agree so we can contact you about your enquiry."

`201` → `{"reference": "BZL-2026-0042"}`. `429` → `{"detail": "Too many submissions. Please try again in a few minutes."}`.

After commit, email `SiteSettings.enquiry_notification_emails` (`fail_silently=True`) via `transaction.on_commit`.

## 5. Preview

1. The dashboard calls `POST /dashboard/{type}/{id}/preview-link/` (Editor+). It gets back `{url, token, expires_at}`, where `url = {FRONTEND_URL}/preview?content_type=portfolio.project&token=…`.
2. The frontend's `/preview` loader calls `GET /api/v1/preview/?content_type=portfolio.project&token=…`.
3. The backend verifies the token with `signing.loads(token, salt="bezaleel.preview", max_age=3600)`. The payload is `{"ct": "portfolio.project", "id": 42}`, and `ct` must equal `content_type`. It loads the object **regardless of status** and returns **exactly the detail shape** of that type's public endpoint, plus `{"preview": {"status": "draft", "content_type": "portfolio.project"}}`.
4. Errors: bad or expired token → `403 {"detail": "This preview link has expired. Open a new preview from the dashboard."}`; unknown type → `400`.

Allowed `content_type` values: `pages.page`, `services.service`, `portfolio.project`, `blog.post`, `core.homepage`. Map each to `(model, detail_serializer)` in one registry dict.

## 6. Implementation patterns

**Public base viewset**
```python
class PublicReadOnlyViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [AllowAny]
    authentication_classes = []          # public: skip JWT parsing entirely
    lookup_field = "slug"

    def get_queryset(self):
        return super().get_queryset().published()

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-cache"
        return response
```

```python
class ProjectViewSet(PublicReadOnlyViewSet):
    queryset = (Project.objects
                .select_related("cover", "client__logo", "testimonial__photo", "share_image")
                .prefetch_related("services", "images__asset", "videos__video__poster"))
    filterset_class = ProjectFilter    # service (slug, via services__slug), medium (ChoiceFilter)

    def get_serializer_class(self):
        return ProjectDetailSerializer if self.action == "retrieve" else ProjectCardSerializer
```
Add `.distinct()` in the filter when filtering across M2M.

**Image serializer**
```python
class ImageSerializer(serializers.ModelSerializer):
    alt = serializers.SerializerMethodField()
    focal_point = serializers.SerializerMethodField()
    renditions = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = ["id", "alt", "width", "height", "focal_point", "renditions",
                  "placeholder", "caption", "credit"]

    def get_alt(self, obj) -> str:
        return "" if obj.is_decorative else obj.alt_text

    def get_focal_point(self, obj) -> dict | None:
        if obj.focal_x is None or obj.focal_y is None:
            return None
        return {"x": obj.focal_x, "y": obj.focal_y}

    def get_renditions(self, obj) -> list[dict]:
        storage = obj.file.storage
        request = self.context.get("request")
        def absolute(url):
            return request.build_absolute_uri(url) if request and url.startswith("/") else url
        return [{"width": int(w), "url": absolute(storage.url(key))}
                for w, key in sorted((obj.renditions or {}).items(), key=lambda kv: int(kv[0]))]
```
In production, S3 storage returns absolute URLs (set `AWS_S3_CUSTOM_DOMAIN`). Locally and in e2e, FileSystemStorage returns `/media/...`, which `absolute()` expands. The frontend renders server-side, so a relative URL would point at the wrong host. Always pass `context={"request": request}` when nesting serializers by hand.

**Schema hygiene**: the return type hints on `get_*` methods (as above) let drf-spectacular type `SerializerMethodField`s. For `APIView`s (`/site/`, `/home/`, `/preview/`, `/clients/`), add `@extend_schema(responses=TheSerializer)`. For the preview response, use a `PolymorphicProxySerializer` keyed on `content_type`. Run `python manage.py spectacular --validate --fail-on-warn` in the test gate, since warnings become `unknown` types on the frontend.
