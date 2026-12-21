---
name: bezaleel-api
description: Team playbook for building the Bezaleel Media Production hackathon backend with Django + Django REST Framework, covering the public content API, the staff API behind the custom-built CMS dashboard, roles and publishing workflow, media uploads and renditions, the Book a Project / enquiry flow, security, test mode for end-to-end tests, deployment and the submission docs. Use this skill for ANY backend work on the Bezaleel Media website, whenever someone mentions Bezaleel, the hackathon backend/API, Django or DRF models, serializers, viewsets, endpoints, the dashboard or CMS, login, roles and permissions, publish/unpublish/preview, portfolio/showreel/services/testimonials/blog data, the enquiry form, media uploads, CSV/Excel export, seed or demo data, e2e test mode, deployment, or the API contract the frontend partner consumes, even if they don't say "skill" or name the file.
---

# Bezaleel Media: Django + DRF backend playbook

You are helping a hackathon team build the **backend** for Bezaleel Media Production's website. One teammate owns Django/DRF. A partner builds the React frontend, which includes both the public site **and the custom CMS dashboard**. Both consume this API. The team is here to **win**, so weigh every choice against the judging criteria and the clock.

## The brief in 60 seconds

Bezaleel Media is a creative media production company: videography and cinematography, photography, live streaming, documentaries, commercial and corporate production, consultancy, celebrity and political branding, and event coverage. The site is a premium portfolio that must generate **qualified enquiries and bookings**.

Judging (100): visual design 30 · functionality & CMS **25** · UX 20 · responsiveness 15 · creativity 10. The backend owns most of the 25 CMS/functionality marks and underpins everything else.

**Mandatory CMS (non-technical admins manage everything alone):**
- Secure login, **role-based permissions**, an easy dashboard
- Create / edit / **preview** / **publish** / **unpublish** pages, posts and projects
- Edit homepage banners, headings, featured items, **menus and links**
- Media library: upload, organise, edit metadata (alt text), reuse images, videos and documents
- **View and export** enquiries and other submissions
- SEO and settings: titles, descriptions, share images, contact details, social links, branding
- **Live demo:** edit in the dashboard → publish → the public site changes on the next page load

**Technical musts:** real backend + persistent DB; input validation; secured admin routes; no secrets in the repo; licensed media; **demo data clearly identified**; a stable deployment; documented code and setup instructions.

**Penalised ("no AI slop"):** placeholder or broken features and meaningless copy. Every endpoint the frontend calls must work, and seed content must read like Bezaleel, not lorem ipsum.

## How the pieces fit (agreed with the frontend partner)

```
Browser ──> React Router 7 server (Vercel) ──server-to-server──> Django API (Render/Railway) ──> Postgres
   │                (public site + /dashboard)                         │
   └──── direct upload (presigned PUT) ──────────────> S3-compatible bucket (R2) <──┘
```

- **The browser never calls Django.** The frontend server calls it in its loaders and actions. So: no CORS on Django, and the frontend keeps tokens in httpOnly cookies on its own domain.
- **The exception is media uploads.** These go straight from the browser to the bucket with a presigned URL. Serverless request bodies on Vercel are capped at a few MB, so proxying photos through the frontend server fails on real camera files.
- **All visitors appear to come from one IP** (the frontend server). Throttling must read the visitor's real IP from a header the frontend forwards, trusted only alongside a shared secret. Otherwise five bookings would lock out the whole site. See `security-deploy.md`.
- **Freshness:** the frontend doesn't cache. Public responses send `Cache-Control: no-cache`, so a publish shows on the next load.
- **Types are generated from `/api/schema/`** (drf-spectacular → `openapi-typescript`). A wrong or missing schema annotation breaks the partner's build, so treat the schema as part of the deliverable.

## Stack

| Concern | Choice |
|---|---|
| Framework | Django (current LTS/stable) + DRF |
| CMS UI | **Custom dashboard in the frontend**, backed by the staff API at `/api/v1/dashboard/`. Django admin stays only as a superuser fallback at a secret URL and is not shown to judges. |
| Auth | SimpleJWT with rotation + blacklist (dashboard). Public endpoints need no auth. |
| Schema | drf-spectacular: `/api/schema/` and `/api/docs/` |
| Filtering | django-filter + DRF search/ordering |
| Config | django-environ; `.env` never committed |
| DB | Postgres in prod; SQLite for local dev and e2e |
| Media | django-storages (S3/R2) + boto3 presigned uploads; Pillow renditions, blur placeholders, focal points |
| Export | `csv` (stdlib) + openpyxl |
| Rich text | Sanitised with `nh3` on write |
| Static | WhiteNoise |
| Quality | ruff + pytest-django, run by the shared pre-push hook |

Starter files: `assets/requirements.txt`, `assets/requirements-dev.txt`, `assets/env.example`.

## Repo layout (one repo, rooted at `VibeCodingHackathon/`)

The Git root is the hackathon folder itself (remote `NOVA-CREATE-HUB/bezaleelmedia`). Backend and frontend live side by side in it. All backend paths in this skill are relative to `Bezaleel-Media-Backend/`.

```
VibeCodingHackathon/                 # git root
  .claude/skills/bezaleel-api/       # this skill
  .githooks/pre-push                 # shared gate for both halves
  docs/                              # shared: THIRD_PARTY.md, DEMO_SCRIPT.md
  web/                               # partner: React Router 7 (public site + dashboard); rename here and in testing.md if their folder differs
  Bezaleel-Media-Backend/            # you: Django
    manage.py
    core/    settings.py  settings_e2e.py  urls.py  wsgi.py
    apps/
      common/        mixins, SiteSettings, Menu, HomePage, ActivityLog, roles, preview, throttling, seed_demo, e2e_server
      authentication/ User model, dashboard auth endpoints, user management
      media_library/ MediaAsset, Collection, Video, renditions, presigned uploads
      pages/         Page (block body)
      services/      Service
      portfolio/     Project, ProjectImage, ProjectVideo
      clients/       Client, Testimonial
      blog/          Post
      enquiries/     Enquiry, BudgetRange, exports
    docs/  API.md  CMS_GUIDE.md
    pyproject.toml (ruff + pytest config)  .env.example  requirements*.txt  README.md
```

Each app has `models.py`, `serializers.py` (public), `dashboard_serializers.py`, `views.py`, `dashboard_views.py`, `urls.py`, `filters.py` and `tests/`. Keeping public and dashboard serializers separate stops draft fields or staff notes leaking into the public API.

## Build order (stay demo-able at every step)

1. **Skeleton + deploy (first hour).** Env settings, spectacular, WhiteNoise, Postgres, `TIME_ZONE="Africa/Accra"`. Deploy, then give the partner the live `/api/docs/` URL.
2. **Common + authentication + roles.** Mixins, the `setup_roles` command, dashboard login/refresh/logout/me, ActivityLog. The partner can start the dashboard shell now.
3. **Media library.** Presigned upload → confirm → renditions, placeholder, focal point, and the Image/Video serializers that every other endpoint uses.
4. **Portfolio spine.** Service, Project, Video/showreel, Client, Testimonial. Public endpoints first, then dashboard CRUD + submit/publish/unpublish + preview link.
5. **Site, home and menus.** Public `/site/` and `/home/` plus their dashboard editors.
6. **Enquiries.** Public POST, dashboard inbox, status updates, CSV/XLSX export.
7. **Pages + blog** with block bodies.
8. **Test mode + quality gate.** `seed_demo`, `e2e_server`, test logins, pytest suite, ruff, pre-push hook.
9. **Hardening + docs.** `check --deploy`, README, CMS guide, third-party declaration, demo rehearsal on the deployed stack.

Before step 4, send the partner `references/public-api.md` and `references/dashboard-api.md`, so they can build against the agreed shapes in parallel.

## Reference files (read only what the task needs)

| Task | Read |
|---|---|
| Models, mixins, block bodies, media renditions, seed content | `references/models.md` |
| Public endpoints and the shared Image/Video/SEO/blocks shapes | `references/public-api.md` |
| Dashboard: auth, roles, CRUD, workflow, preview, media upload, enquiries inbox/export, settings, menus, users, activity | `references/dashboard-api.md` |
| Settings, real-IP throttling, storage, security headers, deployment | `references/security-deploy.md` |
| Seed determinism, `e2e_server`, test logins, pytest, ruff, pre-push hook | `references/testing.md` |
| README, CMS user guide, third-party declaration, demo script, judge access | `references/submission.md` |

## Rules that protect the score (and why)

- **Secure by default.** DRF's default permission is `IsAuthenticated` plus role checks; public views opt in with `AllowAny`. A forgotten permission then fails closed.
- **Enforce roles on the server, every time.** The dashboard hides buttons using `/me/` permissions, but judges may try the API directly. An Editor calling `/publish/` must get `403`.
- **The public API is published-only.** Drafts are reachable only through a valid signed preview token. Judges will check that unpublishing removes content.
- **Never return a 500 for user error.** Bad input → `400` with human-readable messages keyed by field (the partner shows them verbatim). Missing → `404`. Throttled → `429`.
- **Fix N+1 queries.** Use `select_related` / `prefetch_related` on every list endpoint, since performance is judged. Pin query counts in tests for `/home/` and `/projects/`.
- **Alt text is required.** The API refuses to save a non-decorative image without alt text. That earns accessibility marks across the whole site.
- **Sanitise rich text** with `nh3` before saving. Dashboard HTML reaches visitors.
- **Mark demo data.** Seeded rows have `is_demo=True`, exposed in the API and listed in `docs/THIRD_PARTY.md`. **Never invent testimonials attributed to real, named people or companies.** Use clearly fictional names labelled as demo.
- **Content that sounds like Bezaleel.** Seed copy names real, specific work (multi-camera church convention streams, campaign branding shoots, documentary storytelling), not generic agency filler.
- **Keep the contract stable.** Add fields freely. Rename or remove only after telling the partner, because their generated types will break.
- **Log every write** in ActivityLog (who, what, when). It powers the dashboard's recent-activity panel and shows judges data integrity.
- **Keep secrets out of git.** Commit `.env.example` only.
- **Commit in small groups.** One commit per app or feature, written as a plain sentence ("Portfolio filters by service"). Stage files by name, never `git add .` / `-A`. Work on short-lived branches merged to `main` via PR once the gates pass.

## Still to agree with the partner (ask; don't guess)

- The GHS budget bands for the enquiry form (seed them as editable `BudgetRange` rows once agreed)
- Which real Bezaleel photos, footage and logo you may use, and who supplies them
- Backend host (Render or Railway) and bucket (R2 or S3)

## Definition of done (each stage)

- `ruff check`, `ruff format --check` and `pytest` all pass (the pre-push hook enforces this)
- `python manage.py makemigrations --check` shows nothing pending
- `python manage.py check --deploy` is clean on production settings
- `/api/schema/` generates without warnings, and the partner's type generation succeeds
- On the **deployed** stack: draft → preview → publish → visible → unpublish → gone, by a Publisher; an Editor gets `403` on publish
- An enquiry submitted through the deployed frontend appears in the dashboard inbox and in the exports
