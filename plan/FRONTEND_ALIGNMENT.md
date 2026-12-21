# Bezaleel hackathon: frontend plan and what it needs from the backend

This document covers how the frontend will be built and what it expects from the API, so the two halves fit together from day one. Please send back your backend version covering the same ground, then we'll settle the open questions at the end together.

Anything marked **Proposal** is a suggestion, not a decision. Push back where you see it differently.

## 1. What we are building

We're building a premium portfolio site for Bezaleel Media Production, with a CMS that non-technical staff can use. Here's how the marks are weighted:

| Criterion | Marks | What it means for us |
|---|---|---|
| Visual design | 30 | Real imagery, strong type, nothing that looks like a template |
| User experience | 20 | Clear navigation, accessible, booking form easy to finish |
| Functionality and CMS | 25 | Everything works, the CMS is intuitive, data is valid and secure |
| Responsiveness | 15 | Phone, tablet, laptop and large screens |
| Creativity | 10 | A distinctive concept |

The judges will watch a live demo: an admin edits something in the CMS, publishes it, and the public site changes. That journey has to work every time.

## 2. Frontend stack

- **React 19 + TypeScript** in strict mode.
- **React Router 7 in framework mode, with server rendering.** Each page's title, description and share image have to come back in the HTML from the server, so links shared on WhatsApp or social media show a proper preview. A plain single-page app can't do that.
- **Data loading happens on the frontend server** (React Router loaders and actions), not in the browser. The browser never calls Django directly. This means:
  - no CORS setup needed on Django
  - the backend URL stays private
  - the enquiry form posts to our server, which forwards it to yours
- **Zod** validates every API response and the booking form. The server is still the authority on validation.
- **Styling:** Tailwind 4 with our own design tokens. No UI kit, because a stock look costs design marks.
- **Motion:** used sparingly, and always respecting the user's reduced-motion setting.
- **Tests:** Vitest for units and Playwright for end-to-end (see section 6).
- **Hosting:** Vercel. **Proposal.**

## 3. How the frontend talks to the API

These are the conventions I'd like us to agree on.

- **Base path `/api/v1/`, JSON only.**
- **An OpenAPI schema at `/api/schema/`** (drf-spectacular). I'll generate the TypeScript types from it with `openapi-typescript`, so if a field changes on your side, my build breaks immediately instead of the page failing at the demo. This matters more than anything else in this document.
- **snake_case field names, exactly as the serializer has them.** I won't rename anything to camelCase, so a field is called the same thing on both sides.
- **Public endpoints return published content only.** Drafts are reached only through the preview flow (section 5).
- **Dates** are ISO 8601. Date-only fields look like `2026-12-21`. Timezone is Africa/Accra.
- **List endpoints** use DRF page-number pagination: `{ count, next, previous, results }`.
- **Validation errors** come back as `400` with errors keyed by the same field names the request used: `{ "email": ["Enter a valid email address."] }`. Errors not tied to a field go under `non_field_errors`. I show these messages to users as they are, so please write them for humans.
- **Rate limiting** returns `429`. Missing content returns `404`. Neither should ever be a `500`.
- **Freshness:** for the live-publish demo, a published change must show on the next page load. I won't cache API responses on the frontend. Please don't cache public responses for more than a few seconds, or clear the cache on publish.

### Shared shapes

These repeat across many endpoints. Please keep them identical wherever they appear.

**Image.** The frontend picks the right size per screen from `renditions`. Alt text is required, and the CMS should refuse to save an image without it (it's a judged accessibility point).

```json
{
  "id": 12,
  "alt": "Camera operator filming a wedding procession in Kumasi",
  "width": 4000,
  "height": 2667,
  "focal_point": { "x": 0.42, "y": 0.35 },
  "renditions": [
    { "width": 480, "url": "https://.../480.webp" },
    { "width": 800, "url": "https://.../800.webp" },
    { "width": 1200, "url": "https://.../1200.webp" },
    { "width": 1600, "url": "https://.../1600.webp" },
    { "width": 2400, "url": "https://.../2400.webp" }
  ],
  "placeholder": "data:image/webp;base64,..."
}
```

- `focal_point` lets one photo crop well on both a phone and a widescreen. It can be `null`.
- `placeholder` is a tiny blurred version to show while the image loads. It's optional, but it makes the site feel much faster.

**Video:**

```json
{
  "id": 3,
  "title": "Showreel 2026",
  "provider": "youtube",
  "url": "https://www.youtube.com/watch?v=...",
  "embed_url": "https://www.youtube-nocookie.com/embed/...",
  "poster": { "...Image": "..." },
  "duration_seconds": 94
}
```

- `provider` is `youtube`, `vimeo` or `file`.
- I load the player only when someone presses play. Until then the poster is all that loads, which keeps the page fast.

**SEO.** Every page-like object carries this block. Empty fields fall back to the site defaults.

```json
{ "title": "...", "description": "...", "share_image": { "...Image": "..." } }
```

**Body content blocks.** These are for flexible page bodies, such as a Wagtail StreamField. I render each block by its `type` and skip any type I don't know, so you can add a block without breaking the site.

```json
[
  { "id": "a1", "type": "heading", "value": { "text": "...", "level": 2 } },
  { "id": "a2", "type": "rich_text", "value": "<p>Sanitised HTML</p>" },
  { "id": "a3", "type": "image", "value": { "image": { "...Image": "..." }, "caption": "..." } },
  { "id": "a4", "type": "gallery", "value": { "images": [] } },
  { "id": "a5", "type": "video", "value": { "...Video": "..." } },
  { "id": "a6", "type": "quote", "value": { "text": "...", "attribution": "..." } },
  { "id": "a7", "type": "credits", "value": [ { "role": "Director", "name": "..." } ] }
]
```

Rich text must be sanitised HTML with internal links already turned into real URLs. In Wagtail that means calling `expand_db_html` before sending it.

**Demo flag.** The brief says demonstration data must be clearly identified. Every project, testimonial, client and post should carry `"is_demo": true|false`, and the frontend will label demo items visibly.

## 4. Endpoints the frontend needs (proposal)

These are the endpoints I need. The names are only suggestions; what matters is the data each one returns.

| Method and path | Used by | Returns |
|---|---|---|
| `GET /api/v1/site/` | Every page (header, footer) | Site name, logos (light and dark), favicon, main and footer menus, contact details, social links, default SEO |
| `GET /api/v1/home/` | Home | Hero (heading, subheading, showreel Video, poster, call to action), featured projects, featured services, clients, testimonials, latest posts, SEO |
| `GET /api/v1/pages/?path=/about/` | About, and any page the CMS creates | Title, body blocks, SEO |
| `GET /api/v1/services/` | Services | Ordered list: slug, title, short summary, cover Image |
| `GET /api/v1/services/{slug}/` | Service detail | Above plus body blocks, selected projects, testimonials, SEO |
| `GET /api/v1/projects/?service=&medium=&page=` | Portfolio | Paginated list: slug, title, client, services, `medium` (`photo` / `video` / `mixed`), year, location, cover Image, `is_featured`, `is_demo` |
| `GET /api/v1/projects/{slug}/` | Case study | Above plus summary, body blocks, gallery, videos, credits, testimonial, related projects, SEO |
| `GET /api/v1/showreel/` | Showreel | Ordered list of Videos, the main reel first |
| `GET /api/v1/clients/` | Clients and Testimonials | Clients (name, logo, sector) and testimonials (quote, name, role, company, photo, project slug) |
| `GET /api/v1/posts/?page=` | Journal | Paginated: slug, title, excerpt, cover, published date, author |
| `GET /api/v1/posts/{slug}/` | Journal post | Above plus body blocks, SEO |
| `POST /api/v1/enquiries/` | Book a Project, Contact | `201 { "reference": "BZL-2026-0042" }` |
| `GET /api/v1/preview/?content_type=&token=` | CMS preview | The same shape as the page's normal endpoint, but the draft version |

The portfolio filters use real service slugs from `/services/`, so the filter list follows the CMS automatically.

### The enquiry form

| Field | Type | Rules |
|---|---|---|
| `name` | string | required, max 120 |
| `email` | string | required, valid email |
| `phone` | string | optional; Ghana numbers like `0241234567` or `+233...` |
| `service` | slug | required, must be a real service |
| `preferred_date` | date | optional, not in the past |
| `location` | string | optional, max 200 |
| `budget` | choice | required; GHS bands (we agree the bands together) |
| `description` | string | required, 20 to 3000 characters |
| `consent` | boolean | must be `true` |
| `website` | string | honeypot: hidden from people, reject if filled |

- I validate the same rules on the frontend for instant feedback, but your validation is the one that counts.
- Please throttle this endpoint by IP.
- Admins must be able to view the enquiries in the CMS and export them to CSV or Excel. That's a stated CMS requirement.

## 5. The CMS

**Proposal: Wagtail, used headless.** It's Django, and out of the box it covers almost every CMS line in the brief:

- secure login and roles through groups
- preview, publish and unpublish, with revisions
- a media library with collections, tags and alt text
- SEO fields on every page
- site-wide settings for contact details, social links and branding
- an enquiries list with spreadsheet export

Building all that ourselves would eat the whole hackathon.

**Preview.** I'd use `wagtail-headless-preview`. The Preview button opens `https://<frontend>/preview?content_type=...&token=...`, and my page then calls your preview endpoint. That way editors see the real design, not a plain admin view.

**Roles.** The brief asks for role-based permissions. **Proposal:**
- **Editor:** creates and edits drafts, and submits them for review.
- **Publisher:** also publishes and unpublishes.
- **Administrator:** everything, including users and settings.

**Branding.** The admin should carry the Bezaleel logo and colours, so it feels like their tool rather than a default install.

## 6. Testing and the push gate

Nothing goes to GitHub unless the tests pass.

**Frontend gate:** typecheck, lint, unit tests, build, then Playwright end to end. Every end-to-end test runs at four screen sizes (390, 820, 1440 and 2560 pixels wide). Each test also:
- checks that nothing overflows sideways
- runs an accessibility check
- includes keyboard navigation where it matters

**What I need from you for this:** the end-to-end suite runs against the **real** backend with known data, not mocks. Please provide:

1. **One command that starts the backend in test mode** on a port I choose, with a fresh SQLite database and the demo data loaded. For example: `make e2e-backend PORT=8099`.
2. **A seed command** (`python manage.py seed_demo`) that loads believable, licensed demo content marked `is_demo`. It should load the same data every time, so tests can rely on it.
3. **Known test logins**, available only in test settings: one Editor, one Publisher and one Administrator. The suite uses them to run the full journey: edit in the CMS, publish, then check the public site.

**Backend gate (proposal):** `ruff` plus `pytest` (pytest-django), covering at least:
- enquiry validation
- the published-only rule on public endpoints
- the role permissions

**Pre-push hook.** One shared hook runs both gates, so neither of us can push a red build by accident.

## 7. Repository and git

**Proposal:** one repository with `web/` (frontend) and `cms/` (backend). The judges ask for a single Git link, and the end-to-end suite needs both halves side by side.

- **Branches:** short-lived feature branches, merged into `main` through a pull request once the gates pass. `main` should always be deployable.
- **Commits:** plain sentences describing what changed, like `Portfolio filters by service`.
- **Staging:** stage files by name, never `git add -A`, so nobody commits someone else's half-finished work.
- **Secrets:** never committed. Each side keeps a `.env.example` listing every variable with a safe dummy value.

Environment variables the frontend will need from you:

| Variable | Example | Notes |
|---|---|---|
| `API_URL` | `https://cms.example.com/api/v1` | Server-side only, never sent to the browser |
| `PREVIEW_SECRET` | random string | Only if we sign preview links ourselves |

## 8. Deployment (proposal)

- **Frontend:** Vercel.
- **Backend:** Render or Railway, with Postgres.
- **Media:** S3-compatible storage (for example Cloudflare R2), so uploads survive redeploys.
- **Video:** big files go on YouTube or Vimeo and are embedded; we don't stream them from our own server.

Everything served over HTTPS. Admin routes protected, `DEBUG` off in production.

## 9. To decide together

1. Wagtail headless, or plain Django admin with our own extras?
2. Custom DRF endpoints (typed through drf-spectacular, which I prefer), or Wagtail's built-in `/api/v2/`, which is harder to type?
3. One repo or two?
4. Hosting for the backend and media.
5. The budget bands for the enquiry form, in GHS.
6. The final role names and what each can do.
7. Which real Bezaleel photos, footage and logo we're allowed to use, and who's getting them.

## 10. What I'd like in your document

- Your stack and versions.
- Your model list: what's a Page, what's a snippet or plain model, and how they relate.
- Your actual endpoints and response shapes, or a link to the schema once it exists.
- How you'll run the backend locally and in test mode.
- What you need from the frontend side.
- Anything in this document that doesn't work for you.
