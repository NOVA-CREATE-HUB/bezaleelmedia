# Bezaleel Media Production: website and CMS

A premium portfolio website for **Bezaleel Media Production**, a creative media production company in Accra. The company works in visual storytelling, videography and cinematography, photography, live streaming, documentaries, commercial and corporate production, consultancy, celebrity and political branding, and event coverage.

The site has two jobs: to show the work in a way that earns client confidence, and to turn visitors into **qualified project enquiries and bookings**. Non-technical staff manage all of it through a **custom-built CMS dashboard**, with no developer needed.

Built for the Nova Create Hub website development hackathon.

> **Status:** in active development. The frontend shell and the backend scaffold are in place, and the remaining features are being built in the milestones in [`plan/BACKEND_BUILD_PLAN.md`](plan/BACKEND_BUILD_PLAN.md). Deployed URLs and judge access will be added here before submission.

---

## Contents

1. [Who it's for](#who-its-for)
2. [Features](#features)
3. [Architecture](#architecture)
4. [Tech stack](#tech-stack)
5. [Repository layout](#repository-layout)
6. [Getting started](#getting-started)
7. [Environment variables](#environment-variables)
8. [Testing and the quality gate](#testing-and-the-quality-gate)
9. [API](#api)
10. [Roles and permissions](#roles-and-permissions)
11. [Security](#security)
12. [Accessibility and performance](#accessibility-and-performance)
13. [Deployment](#deployment)
14. [Demo data and third-party assets](#demo-data-and-third-party-assets)
15. [Contributing](#contributing)
16. [Documentation index](#documentation-index)

---

## Who it's for

### Visitors and clients

| User | Who they are | What they can do |
|---|---|---|
| **Prospective client** | Businesses, churches and ministries, event organisers, political campaigns, public figures and individuals looking to hire a production company | Find the right service, browse the portfolio filtered by service or medium, watch the showreel, read case studies and testimonials, then **book a project** or ask for a quote. They get a booking reference on screen straight away. |
| **Returning client or referral** | Someone who has worked with Bezaleel before, or was sent a link by someone who has | Go straight to a service or case study from a shared link (with a proper preview on WhatsApp and social media), find contact details, WhatsApp and phone in the footer, and book again |
| **Event attendee or fan** | People looking for coverage of an event, a reel or a public figure's work | Watch the showreel and project videos, browse galleries, read journal posts |
| **Journal reader, press or partner** | People following the company's work and news | Read journal posts and the About page, share pages, get in touch through the contact form |
| **Visitor using assistive technology** | Anyone using a screen reader, keyboard only or reduced motion | Use every page and form: alt text on every image, keyboard navigation, accessible forms, motion that respects their settings |

Browsing and booking never need an account.

### Customers with an account (optional)

| User | Who they are | What they can do |
|---|---|---|
| **Customer** | A client who has booked, or wants to follow their project after booking | Create an account (or add one after booking as a guest), verify their email, and see all their bookings in one place: status timeline, messages with the Bezaleel team, quotes to accept or decline, reference files (briefs, mood boards, scripts) and, once the project is complete, a review the team can publish |

Customers only ever see their own bookings. Guest bookings are linked to an account only after the customer verifies the email address they were made with.

### Bezaleel staff (dashboard, login required)

| User | Typical person | What they can do |
|---|---|---|
| **Editor** | Content or social media staff | Write and update drafts (projects, services, pages, journal posts, testimonials), upload media with alt text and credits, preview, submit for review, handle enquiries, and see analytics on how the site and their content perform |
| **Publisher** | Creative lead or studio manager | Everything an Editor can, plus publish and unpublish, edit live content, change the homepage and menus, delete content and export enquiries |
| **Administrator** | Owner or operations lead | Everything, plus site settings (contact details, social links, logos, default SEO), budget bands, user accounts and roles, and the activity log |

The full capability table is in [Roles and permissions](#roles-and-permissions).

---

## Features

### Public website

| Feature | What it does |
|---|---|
| Homepage | Showreel hero, editable headings, featured services and projects, clients, testimonials, latest journal posts, booking call to action |
| Services | Eight service areas, each with a detail page, related projects and testimonials |
| Portfolio | Project grid filtered by service and by medium (photo, video, mixed) |
| Case studies | Story told in content blocks, with gallery, videos, credits, testimonial and related projects |
| Showreel | All reels, main reel first; the video player loads only when someone presses play |
| Clients and testimonials | Client logos and quotes, linked to projects |
| Journal | News and behind-the-scenes posts with reading time |
| About and other pages | Built from content blocks and addressed by path (`/about`) |
| Book a Project | Service, preferred date, location, budget band and description, validated on the server, with a reference number on submission |
| Contact | A lighter version of the same form |
| SEO and sharing | Title, description and share image for every page, so links shared on WhatsApp and social media show a proper preview |
| Responsive images | Five sizes per image (480 to 2400px), focal-point cropping, blur placeholders while loading, required alt text |

### Customer portal (`/account`)

| Feature | What it does |
|---|---|
| Sign up and sign in | Optional account with email verification and password reset; booking as a guest still works |
| My bookings | Every booking with its reference, service, dates, budget and a status timeline (received → in progress → quoted → booked → completed) |
| Messages | A conversation with the Bezaleel team on each booking, with email notifications both ways; staff internal notes stay private |
| Quotes | View a quote (amount in GHS, details, PDF) and accept or decline it; accepting confirms the booking |
| Reference files | Upload briefs, mood boards and scripts to a booking, privately |
| Reviews | Leave a testimonial after a completed project; it's published only after a Publisher approves it |
| Account settings | Edit profile, change password, delete account (personal data removed, booking records kept for the business) |

### CMS dashboard

| Feature | What it does |
|---|---|
| Login | Email and password, sessions that expire and can be revoked, rate-limited sign-in |
| Roles | Editor, Publisher and Administrator, enforced by the server (see [Roles and permissions](#roles-and-permissions)) |
| Publishing workflow | Draft → submit for review → publish or reject; unpublish at any time; checks that required content is present before going live |
| Preview | See a draft in the real site design through a time-limited link before publishing |
| Content editing | Services, projects, pages, journal posts, clients, testimonials, videos and showreels; drag to reorder |
| Media library | Upload images, videos and documents; edit alt text, caption, credit and licence; set a focal point; organise in collections and tags; find images missing alt text; see where a file is used |
| Homepage and menus | Edit the hero, section headings, featured items and the main and footer menus |
| Site settings | Logos, favicon, contact details, social links, default SEO, notification emails |
| Enquiries | Inbox with filters, statuses, assignees and internal notes; message threads with customers; send quotes; export to CSV or Excel |
| Customers | List of customer accounts and their bookings (Administrator) |
| Review queue | Testimonials submitted by customers wait here until a Publisher approves them |
| Users | Add staff, change roles, deactivate accounts |
| Overview and activity | Landing page with counts, items awaiting review and recent enquiries; a log of who changed what and when |

### Analytics, insights and impressions

Every visit, click and engagement becomes information the team can act on. It's measured first-party inside our own system, without cookies or personal data, and shown in the dashboard.

| View | What it tells the team |
|---|---|
| Overview | Visitors, sessions, page views, engaged time, bounce rate, enquiries and **visit-to-enquiry conversion**, compared with the previous period; who's on the site now |
| Acquisition | Which sources, social platforms and campaigns bring visitors, and which bring **enquiries and bookings**; by device and country |
| Content performance | Views, impressions and click-through, engaged time, scroll depth and video completion for every project, service, post and reel; **content that converts** (work viewed before someone booked) |
| Booking funnel | How many people view, start and finish the booking form, where they drop off, and which fields cause errors |
| Engagement | Button click rates, which services people filter by, WhatsApp/phone/email clicks, gallery and video engagement |
| Enquiries and revenue | Enquiries by service, budget, location and lead time; pipeline from new to booked; staff response time; accepted quote value by service and source |
| Customers | Sign-ups, repeat customers, reviews |
| Insight cards | Plain-English findings with a suggested action, such as *"58% of booking forms are abandoned at the budget field"* or *"Visitors from WhatsApp book 3× more often than visitors from Instagram"* |
| Per-item stats | Each project, service and post shows its own performance in the editor |

Date ranges, period comparison, filters (source, device, country, content) and CSV export.

**What's measured:** page views, engaged time, scroll depth; card **impressions** (actually seen on screen) and clicks; button, menu, filter, share, download and outbound clicks; video plays and completion; gallery views; every step of the booking form (which field, never what was typed); customer portal actions. Each enquiry records the source, landing page and content that led to it.

The live judging demo follows the journey the brief asks for: **edit in the dashboard → publish → the public site changes on the next page load.**

---

## Architecture

```
                 ┌──────────────────────────────────────────┐
  Visitor or     │  Frontend server (web/)                  │   server to server   ┌──────────────────────────┐
  staff browser ─┤  React Router 8, server-rendered         ├─────────────────────►│  Django API              │
                 │  public site + /dashboard                │   JSON, /api/v1/     │  (Bezaleel-Media-Backend)│
                 └──────────────────────────────────────────┘                      └────────────┬─────────────┘
        │                                                                                         │
        │  direct upload (presigned PUT)            ┌────────────────────────────┐                │
        └──────────────────────────────────────────►│  S3-compatible media bucket│◄───────────────┤
                                                    └────────────────────────────┘                │
                                                                                     ┌────────────▼─────────────┐
                                                                                     │  PostgreSQL              │
                                                                                     └──────────────────────────┘
```

Key decisions:

- **The browser never calls Django directly.** The frontend loads data on its own server, so pages are fully rendered (good for SEO and share previews), the API address stays private, and Django needs no CORS.
- **Media uploads are the one exception.** They go straight from the browser to the storage bucket through a short-lived signed URL, so large camera files never pass through a serverless function.
- **One API contract.** The backend publishes an OpenAPI schema at `/api/schema/`. The frontend validates every response against matching shapes in `web/app/lib/api/schemas.ts`, so a changed field fails loudly, not silently.
- **Fresh content.** Public API responses aren't cached, so a publish shows up on the next page load.
- **Real visitor IPs for rate limiting.** All requests reach Django from the frontend server, so the frontend forwards each visitor's IP in a header signed with a shared secret.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript (strict), React Router 8 with server rendering, Tailwind CSS 4, Zod |
| Frontend tests | Vitest (unit), Playwright + axe (end-to-end and accessibility, at four screen sizes) |
| Backend | Python 3.12+, Django 6.1, Django REST Framework, SimpleJWT, drf-spectacular, django-filter |
| Backend tests | pytest, pytest-django, ruff |
| Data | PostgreSQL in production, SQLite for local development and tests |
| Media | S3-compatible storage (e.g. Cloudflare R2) via django-storages; Pillow for image sizes and placeholders |
| Other | WhiteNoise (static files), nh3 (HTML sanitising), openpyxl (Excel export), gunicorn |

Exact versions are pinned in [`Bezaleel-Media-Backend/requirements.txt`](Bezaleel-Media-Backend/requirements.txt) and [`web/package-lock.json`](web/package-lock.json).

---

## Repository layout

```
.
├── Bezaleel-Media-Backend/   Django API and CMS backend (see its README)
│   ├── core/                 project settings, URLs, health check
│   └── apps/                 one Django app per domain (authentication, …)
├── web/                      React Router frontend: public site and dashboard (see its README)
├── plan/                     brief, frontend alignment, backend build plan, repo list
├── .claude/skills/           bezaleel-api: the backend team playbook for Claude Code
├── .githooks/pre-push        shared quality gate for both halves
└── README.md                 this file
```

---

## Getting started

### Prerequisites

- **Git**
- **Python 3.12 or newer** (developed on 3.14)
- **Node.js 22 or newer** and npm

### 1. Clone and enable the shared hook

```bash
git clone https://github.com/NOVA-CREATE-HUB/bezaleelmedia.git
cd bezaleelmedia
git config core.hooksPath .githooks
```

(`npm install` in `web/` also sets the hook path.)

### 2. Backend

```bash
cd Bezaleel-Media-Backend
python -m venv .venv
.venv\Scripts\activate              # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
copy .env.example .env              # macOS/Linux: cp .env.example .env
```

Set `SECRET_KEY` in `.env` to a long random string. Then:

```bash
python manage.py migrate
python manage.py createcachetable
python manage.py createsuperuser
python manage.py runserver          # http://127.0.0.1:8000
```

Check it's up at http://127.0.0.1:8000/api/health/ and browse the API at http://127.0.0.1:8000/api/docs/.

### 3. Frontend

In a second terminal:

```bash
cd web
npm install
cp .env.example .env
npx playwright install chromium     # once, for the end-to-end tests
```

Until the backend serves the content endpoints, run the mock API and the site in two terminals:

```bash
npm run mock-api                    # demo API on http://localhost:4010
npm run dev                         # site on http://localhost:5173
```

To use the real backend, set `API_URL=http://127.0.0.1:8000/api/v1` in `web/.env`.

More detail: [backend README](Bezaleel-Media-Backend/README.md) · [frontend README](web/README.md).

---

## Environment variables

Each half has a `.env.example` listing every variable with a safe dummy value. Copy it to `.env`, which git ignores. **Never commit real secrets.**

### Backend (`Bezaleel-Media-Backend/.env`)

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Django secret key (required) |
| `DEBUG` | `True` locally, `False` in production |
| `ALLOWED_HOSTS` | Comma-separated host names the API answers on |
| `CSRF_TRUSTED_ORIGINS` | Origins for the fallback Django admin |
| `ADMIN_URL` | Path of the superuser-only Django admin (change it in production) |
| `DATABASE_URL` | PostgreSQL URL; omit locally to use SQLite |
| `FRONTEND_URL` | Public URL of the frontend (preview links, bucket CORS) |
| `FRONTEND_SHARED_SECRET` | Shared with the frontend server; authenticates the forwarded visitor IP |
| `USE_S3` and `AWS_*` | Media bucket settings (`USE_S3=False` stores media on local disk) |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | SMTP for enquiry, booking and account emails. Leave `EMAIL_HOST` empty locally to print emails to the console |
| `DEFAULT_FROM_EMAIL`, `ENQUIRY_NOTIFY_EMAILS` | Sender address, and who is told about new enquiries |
| `E2E_PASSWORD` | Password for test-mode logins only |

### Frontend (`web/.env`)

| Variable | Purpose |
|---|---|
| `API_URL` | Backend API base URL, read only on the server |
| `SITE_URL` | This site's public address, used in share links |

---

## Testing and the quality gate

**Nothing reaches GitHub unless both halves pass.** The shared hook in [`.githooks/pre-push`](.githooks/pre-push) runs on every `git push`:

| Half | Checks |
|---|---|
| Backend | `ruff check`, `ruff format --check`, migrations check, OpenAPI schema validation, `pytest` |
| Frontend | Typecheck, ESLint, Vitest unit tests, production build, Playwright end-to-end tests |

The end-to-end tests run every page at **390 × 844 (phone), 820 × 1180 (tablet), 1440 × 900 (laptop) and 2560 × 1440 (large screen)**. On each page they check that nothing overflows sideways, that the page passes WCAG 2.1 AA checks with axe, and that there are no browser errors.

Run the checks by hand:

```bash
# Backend
cd Bezaleel-Media-Backend
python -m ruff check . && python -m ruff format --check .
python manage.py makemigrations --check --dry-run --settings=core.settings_e2e
python -m pytest

# Frontend
cd web
npm run gate
```

Backend tests use `core.settings_e2e`: an isolated SQLite database, local media, fast password hashing and relaxed rate limits.

---

## API

| URL | What it is |
|---|---|
| `/api/health/` | Health check (database and storage) |
| `/api/docs/` | Interactive API documentation (Swagger UI) |
| `/api/schema/` | OpenAPI schema; the frontend generates its types from it |
| `/api/v1/…` | Public content endpoints (published content only) |
| `/api/v1/dashboard/…` | Staff endpoints behind login and roles |
| `/api/v1/account/…` | Customer portal endpoints: sign-up, verification, password reset, own bookings, messages, quotes, reviews |
| `/api/v1/analytics/events/` | Event collection, accepted only from the frontend server (shared secret) |
| `/api/v1/dashboard/analytics/…` | Analytics views, insight cards, real-time and export for staff |

Conventions: JSON with snake_case fields, slugs in public URLs, ISO 8601 dates (Africa/Accra time), page-number pagination (`count`, `next`, `previous`, `results`), and human-readable validation errors keyed by field. The full contract is in [`.claude/skills/bezaleel-api/references/public-api.md`](.claude/skills/bezaleel-api/references/public-api.md) and [`dashboard-api.md`](.claude/skills/bezaleel-api/references/dashboard-api.md).

---

## Roles and permissions

| Capability | Editor | Publisher | Administrator |
|---|:---:|:---:|:---:|
| Create and edit drafts, upload media, edit media details | ✓ | ✓ | ✓ |
| Submit for review, open previews | ✓ | ✓ | ✓ |
| Publish, unpublish, reject; edit published content | | ✓ | ✓ |
| Edit homepage and menus | | ✓ | ✓ |
| View enquiries, update status and notes | ✓ | ✓ | ✓ |
| Export enquiries | | ✓ | ✓ |
| View analytics and insight cards | ✓ | ✓ | ✓ |
| Export analytics | | ✓ | ✓ |
| Delete content and media | | ✓ | ✓ |
| Site settings and budget bands | | | ✓ |
| Manage users and view the activity log | | | ✓ |

The server enforces every rule. The dashboard only hides buttons the current role can't use.

**Customers** are a separate role with no dashboard access at all. In the customer portal they can see and act only on their own bookings, messages, quotes, files and reviews.

---

## Security

- Every endpoint requires login unless it is deliberately public
- Roles are checked on the server for every action
- Customers can reach only their own records, and guest bookings are linked to an account only after email verification
- **Privacy-friendly analytics:** no cookies, no stored IP addresses, no names, emails or form contents in events. Visitors are counted with an anonymous ID that changes every day, Do Not Track is respected, staff and bots are excluded, and raw events are deleted after 90 days (only daily totals are kept)
- Short-lived access tokens with rotating, revocable refresh tokens; rate-limited login with a generic error message
- Booking and contact forms: server-side validation, a hidden spam trap and per-visitor rate limits
- Rich text sanitised before saving; uploads checked by type and size, then re-checked after upload, with server-generated file names
- Spreadsheet exports protected against formula injection
- Secrets only in environment variables; `.env` and local deployment notes are git-ignored
- Production: HTTPS redirect, secure cookies, HSTS, `nosniff`, clickjacking protection; the fallback Django admin is limited to superusers at a non-default URL

**Last checked (M9):**

| Check | Result |
|---|---|
| `python manage.py check --deploy` with production settings | Two accepted warnings: W005 and W021. HSTS covers the API host only, and preload is off until the final domain is settled. Raise `SECURE_HSTS_SECONDS` and turn on subdomains and preload once it is |
| `pip-audit` on the installed backend packages | No known vulnerabilities |
| OpenAPI schema (`spectacular --validate --fail-on-warn`) | Clean |

---

## Accessibility and performance

- Alt text is required for every non-decorative image, both in the CMS and in the API
- WCAG 2.1 AA checks with axe on every page at four screen sizes, as part of the quality gate
- Keyboard-navigable menus; reduced-motion preferences respected
- Images in five sizes in WebP, with blur placeholders and width/height to prevent layout shift
- Videos load only when played
- Server-rendered pages, and list endpoints written to avoid repeated database queries

---

## Deployment

| Part | Target |
|---|---|
| Frontend | Vercel |
| Backend | Render, from the blueprint in [`render.yaml`](render.yaml) |
| Database | Render PostgreSQL |
| Media | Cloudflare R2 (S3-compatible) |
| Daily job | `rollup_analytics` and `purge_analytics` as a Render cron job |

The build script installs the requirements, then runs `collectstatic`, `migrate`, `createcachetable` and `setup_roles`; Render then starts `gunicorn core.wsgi`. Step-by-step instructions, including the bucket, email and first seed, are in [`Bezaleel-Media-Backend/docs/DEPLOY.md`](Bezaleel-Media-Backend/docs/DEPLOY.md).

Deployed URLs, the CMS URL and judge access will be listed here before submission.

---

## Demo data and third-party assets

- `python manage.py seed_demo` loads demonstration content: eight services, portfolio projects, clients, testimonials, journal posts, pages, menus and budget bands. `--with-analytics` adds generated traffic for the analytics screens. Running it again changes nothing, and it never overwrites edits made in the dashboard.
- Every demo row is flagged `is_demo`, and demo clients and people are fictional and end in "(demo)". `seed_demo --flush-demo` removes them once real content is in.
- The seed ships no images or video. Licensed media is supplied by the frontend team and credited in [`web/public/demo/CREDITS.txt`](web/public/demo/CREDITS.txt).
- The full declaration of third-party assets, libraries, services and AI tools is in [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md).

---

## Known limitations

- The weekly analytics email digest from the feature list isn't built. The same figures are on the analytics screens and in the export.
- The backend serves no images until licensed media is uploaded through the dashboard.
- HSTS is set for the API host only, until the final domain is settled (see Security).
- Real-time analytics refresh when the page asks for them (polling), not as a live stream.

---

## Contributing

- Branch from `main`; open a pull request into `main` once the gate passes
- Keep commits small and grouped by feature, with plain-sentence subjects (e.g. `Portfolio filters by service`)
- Stage files by name; never `git add .` or `git add -A`
- Don't rename or remove an API field without telling the other half first; adding fields is always safe

---

## Documentation index

| Document | What's in it |
|---|---|
| [`Bezaleel-Media-Backend/README.md`](Bezaleel-Media-Backend/README.md) | Backend setup, layout, quality gate |
| [`Bezaleel-Media-Backend/docs/API.md`](Bezaleel-Media-Backend/docs/API.md) | API guide: headers, errors, rate limits, workflow, preview, uploads, customer portal, analytics events |
| [`Bezaleel-Media-Backend/docs/CMS_GUIDE.md`](Bezaleel-Media-Backend/docs/CMS_GUIDE.md) | Dashboard guide for the studio team, no technical knowledge needed |
| [`Bezaleel-Media-Backend/docs/DEPLOY.md`](Bezaleel-Media-Backend/docs/DEPLOY.md) | Deploying the API on Render with R2 and SMTP |
| [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md) | Third-party assets, libraries, services, AI tools and demo data |
| [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) | The 7-minute judging walk-through |
| [`DEMO_LOCAL_ACCOUNTS.md`](DEMO_LOCAL_ACCOUNTS.md) | Local test logins for every role |
| [`web/README.md`](web/README.md) | Frontend setup, scripts, code layout rules, testing |
| [`plan/BACKEND_BUILD_PLAN.md`](plan/BACKEND_BUILD_PLAN.md) | Backend milestones, handoffs, cut list, open questions |
| [`plan/FRONTEND_ALIGNMENT.md`](plan/FRONTEND_ALIGNMENT.md) | Frontend plan and what it needs from the backend |
| [`plan/UI_INSIGHT.md`](plan/UI_INSIGHT.md) | Brief for the UI designer: screens, states, tokens, accessibility and handoff |
| [`plan/03_Bezaleel_Media_Production_Hackathon_Brief.docx`](plan/03_Bezaleel_Media_Production_Hackathon_Brief.docx) | The hackathon brief |
| [`.claude/skills/bezaleel-api/`](.claude/skills/bezaleel-api/SKILL.md) | Backend playbook: models, API contract, security, testing, submission |
