# Bezaleel Media: backend build plan

Owner: backend (Django + DRF) · Partner: frontend + dashboard UI (`web/`) · Last updated: 2026-12-21

This is the working plan for everything the backend has to deliver. The *how* (code patterns, shapes, settings) lives in the `bezaleel-api` skill (`.claude/skills/bezaleel-api/`). This document covers the *what, in which order, and when it's done*.

---

## 1. Where we are

| Item | Status |
|---|---|
| Brief reviewed, judging weights mapped | Done |
| Frontend alignment (`plan/FRONTEND_ALIGNMENT.md`) reconciled; CMS = custom dashboard, not Wagtail | Done |
| Backend skill (playbook) in repo | Done (on `main`) |
| Django scaffold: `core` project, `authentication` app (email-login user), health, schema/docs, settings_e2e, tests | Done locally on branch `backend/scaffold`, **not pushed yet** |
| Frontend scaffold (`web/`): site shell, Zod schemas for `/site/` and `/home/`, mock API | Done by partner (on `main`) |
| Contract check | The frontend's `app/lib/api/schemas.ts` matches `public-api.md` exactly (Image, Video, SEO, Site, Home, cards). **Build to those shapes.** |

## 2. What wins marks (keep this in view)

| Criterion | Marks | What the backend contributes |
|---|---|---|
| Functionality & CMS | 25 | Every CMS requirement working: roles, draft/preview/publish, media library, menus, settings, enquiries + export, the live demo |
| UX | 20 | Fast responses, human error messages, a booking form that never 500s |
| Visual design | 30 | Rich, well-structured content: renditions, focal points, blur placeholders, real copy |
| Responsiveness | 15 | Renditions at 480–2400px so every screen gets the right image |
| Creativity | 10 | Content model (blocks, credits, case-study structure) that lets the partner tell stories |

## 3. Naming decisions (code wins over skill text)

The skill was written before the scaffold. Where they differ, follow this table, and update the skill in one pass (task M0.3).

| Skill says | We use | Why |
|---|---|---|
| `config/` project package | `core/` | Your choice at scaffold |
| `apps/accounts/` | `apps/authentication/` | Your choice at scaffold |
| `apps/core/` (shared app) | `apps/common/` | Avoids clashing with the `core` project package |
| `config.settings_e2e` | `core.settings_e2e` | Follows the package name |
| `EMAIL_BACKEND` setting | `MAILERS` | Django 6.1 deprecates `EMAIL_BACKEND` |
| `apps.core.throttling`, `apps.core.permissions`… | `apps.common.throttling`, `apps.common.permissions`… | Follows the rename |

App responsibilities:

| App | Owns |
|---|---|
| `authentication` | User model, login/refresh/logout/me/password, user management, `setup_roles`, `create_e2e_users` |
| `common` | Mixins (TimeStamped, Publishable, SEOFields), workflow, permissions, throttling, blocks, SiteSettings, Menu, HomePage, ActivityLog, preview, exception handler, `seed_demo`, `e2e_server` |
| `media_library` | MediaAsset, Collection, Video, renditions, presigned uploads, Image/Video serializers |
| `services` | Service |
| `portfolio` | Project, ProjectImage, ProjectVideo, showreel endpoint |
| `clients` | Client, Testimonial |
| `pages` | Page (path-addressed, block body) |
| `blog` | Post |
| `enquiries` | Enquiry, BudgetRange, export |
| `customers` | CustomerProfile, customer sign-up, email verification, password reset, "My bookings", booking messages, quotes, reference files, review submission |
| `analytics` | Event ingestion, visitor/session derivation, attribution on enquiries, aggregate queries, insight rules, analytics dashboard endpoints, retention and rollups |

## 4. Milestones

Each milestone is **one branch → PR → merge to `main`**, and ends demo-able. Priority: **Must** = required by the brief or judged directly; **Should** = strong marks, cut only under pressure; **Could** = polish.

Estimates are focused hours for one developer. The deadline isn't confirmed yet (see §8). When it is, map these onto the clock and apply the cut list (§6) if needed.

### M0: Land the scaffold and deploy (Must, ~1h)

| # | Task | Done when |
|---|---|---|
| M0.1 | Push `backend/scaffold`, PR, merge | On `main`; pre-push gate green |
| M0.2 | Add root `.gitattributes` with `.githooks/* text eol=lf` | Hook survives a fresh Windows checkout |
| M0.3 | Update the skill for the naming table in §3 | Skill and code agree |
| M0.4 | Create backend service (Render/Railway) + Postgres; set env vars; `build.sh` | `https://<api>/api/health/` returns `ok`; `/api/docs/` loads |
| M0.5 | Send the partner the live `/api/docs/` + `/api/schema/` URLs | Partner can run `openapi-typescript` against it |

### M1: Common foundation + dashboard auth + roles (Must, ~2.5h)

| # | Task | Done when |
|---|---|---|
| M1.1 | `apps/common`: TimeStamped, Publishable (+ `PublishableQuerySet.published()`), SEOFields, custom permissions on SiteSettings (`publish_content`, `manage_settings`, `manage_menus`, `manage_users`, `export_enquiries`, `view_activity`) | Migrations committed |
| M1.2 | Workflow service: submit / publish / unpublish / reject with go-live validation hooks | Unit tests for each legal and illegal transition |
| M1.3 | `StaffModelPermissions` (GET needs view perm), `HasPerm(...)`, custom exception handler (IntegrityError/ProtectedError → 400/409 with human text) | Tests: anonymous → 401, wrong role → 403 with a sentence |
| M1.4 | Real-IP throttles: `ClientAnonRateThrottle`, `ClientScopedRateThrottle`, `LoginRateThrottle`; add the anon throttle to DRF defaults | Test: two `X-Client-IP`s with the secret get separate buckets |
| M1.5 | `setup_roles` (Editor / Publisher / Administrator), idempotent | Re-running changes nothing |
| M1.6 | Auth endpoints: `auth/login/`, `auth/refresh/`, `auth/logout/`, `me/`, `me/password/` | Login by email; generic error; rotation + blacklist; `/me/` returns role + `can_*` flags |
| M1.7 | ActivityLog model + `log()` helper; login logged | Row written on login |

**Handoff:** the partner can build dashboard login, session refresh and a role-aware shell.

### M2: Media library (Must, ~2.5h)

| # | Task | Done when |
|---|---|---|
| M2.1 | MediaAsset, Collection, Video models; alt-text rule; upload limits | Image without alt (not decorative) → 400 |
| M2.2 | `process_image`: renditions 480/800/1200/1600/2400 (WebP, ≤ original), blur placeholder, width/height, EXIF orientation | Test with a generated PNG; renditions ascending |
| M2.3 | Upload flow: `media/upload-url/` (presigned or `{"method":"direct"}`), `media/` confirm (HEAD re-validation) and direct multipart in local/e2e | Works locally with filesystem; works on prod with R2 |
| M2.4 | Dashboard media endpoints: list (filters incl. `missing_alt`), PATCH metadata + focal point, usages, delete (409 when in use), collections | Tests for 409 and usages |
| M2.5 | Public `ImageSerializer` / `VideoSerializer` (absolute URLs, `embed_url` parsing for YouTube/Vimeo) | Output matches `imageSchema` / `videoSchema` in `web/app/lib/api/schemas.ts` |
| M2.6 | Bucket CORS (PUT/GET/HEAD from the frontend origin) | Browser upload succeeds from the deployed dashboard |

**Handoff:** the partner can build the media library screen and every image component.

### M3: Portfolio spine (Must, ~3h)

| # | Task | Done when |
|---|---|---|
| M3.1 | Service, Project (+ ProjectImage, ProjectVideo, `medium`, credits, testimonial FK), Client, Testimonial; Video `is_showreel` / `is_main_showreel` | Migrations committed |
| M3.2 | Block body: validation on write (per-type), batched expansion on read, `nh3` sanitising | Unknown type → 400; deleted asset → block dropped, no crash |
| M3.3 | Public: `/services/`, `/services/{slug}/`, `/projects/?service=&medium=&page=`, `/projects/{slug}/` (related, gallery, videos), `/showreel/`, `/clients/` | Published-only; query-count tests; shapes match the frontend schemas |
| M3.4 | Dashboard CRUD + `submit` / `publish` / `unpublish` / `reject` / `preview-link` / `reorder` for services, projects, clients, testimonials, videos | Editor 403 on publish; Editor 403 editing a published item |
| M3.5 | `/preview/?content_type=&token=` with signed tokens (1h) | Draft visible only with a valid token; expired → 403 with a sentence |

**Handoff:** portfolio, case-study, services and showreel pages plus their dashboard editors. This is the core of the live demo.

### M4: Site settings, home, menus (Must, ~1.5h)

| # | Task | Done when |
|---|---|---|
| M4.1 | SiteSettings, Menu/MenuItem, HomePage singletons | Migrations committed |
| M4.2 | Public `/site/` and `/home/` | Responses validate against `siteSchema` / `homeSchema`; SEO fallbacks applied server-side |
| M4.3 | Dashboard `settings/` (Administrator), `home/` + `home/preview-link/` (Publisher+), `menus/` + `menus/{location}/` tree PUT | Menu PUT is atomic; depth ≤ 2 |
| M4.4 | Menu hrefs: emit **without trailing slash** (`/about`, `/portfolio`) to match the frontend routes; Page paths are stored normalised | Header links in `/site/` resolve on the frontend |

**Handoff:** the partner swaps the mock `/site/` and `/home/` for the real API. That's the first end-to-end integration.

### M5: Enquiries (Must, ~2h)

| # | Task | Done when |
|---|---|---|
| M5.1 | BudgetRange, Enquiry (`kind` booking/contact, `BZL-YYYY-NNNN` reference, `client_ip`) | Migrations committed |
| M5.2 | Public `POST /enquiries/` (validation rules + messages from `public-api.md` §4, honeypot, scoped throttle) and `GET /enquiries/options/` | Tests for each rule; honeypot → fake 201; 6th booking/hour from one IP → 429 |
| M5.3 | Notification email on commit (fail silently) | Locmem outbox has one mail in tests |
| M5.4 | Dashboard inbox: list/filter/search, PATCH status/assignee/notes, `stats/`, `export/?format=csv\|xlsx` with formula-injection guard + BOM | Editor 403 on export; `=HYPERLINK(` exported as text |

**Handoff:** Book a Project and Contact pages, the dashboard inbox and export. The partner's frontend server must forward `X-Client-IP` + `X-Frontend-Secret` on the POST.

### M5C: Customer accounts and portal (Should, ~4h; added so customers take part, not just browse)

Customers get their own accounts so they can follow and shape their project after booking. **Booking stays open to guests**: an account is offered, never forced, because a sign-up wall in front of the booking form would cost enquiries and UX marks.

**Design rules**
- One `User` model, with customers in a **Customer** group and no staff groups. Every `/dashboard/` endpoint rejects customers (`403`), and every `/account/` endpoint shows only the signed-in customer's own records (object-level checks, tested).
- **Verify the email before linking past bookings.** Guest enquiries with the same email are attached to the account only after the customer clicks the verification link. Otherwise anyone could register with someone else's email and read their bookings.
- Same login flow as staff (JWT through the frontend server), with separate, rate-limited sign-up and password-reset endpoints, and no account enumeration.
- Customer emails (verification, password reset, status updates, new messages) need a real mail provider in production, which makes open question 6 a blocker for this milestone.

| # | Task | Priority | Done when |
|---|---|---|---|
| M5C.1 | `customers` app: `CustomerProfile` (phone, organisation, marketing consent), Customer group in `setup_roles`; `Enquiry.customer` FK (null for guests) | Must | Migrations committed |
| M5C.2 | `account/register/` (name, email, phone, password), `account/verify-email/` (signed token), `account/password-reset/` + `account/password-reset/confirm/` (Django token generator); login reuses `auth/login/`, and `/me/` returns `role: "customer"` | Must | Unverified customers can sign in but see no linked guest bookings; reset tokens single-use and time-limited |
| M5C.3 | Booking while signed in: `POST /enquiries/` attaches `customer` automatically and pre-fills name/email/phone; on verification, link earlier guest enquiries with the same email | Must | Tests: a verified account sees its guest bookings; an unverified one doesn't |
| M5C.4 | `account/bookings/` list + detail: reference, service, dates, budget, a **status timeline** (received → in progress → quoted → booked → completed) and customer-safe notes. Staff internal notes and IP never appear | Must | Customer A gets `404` for customer B's booking |
| M5C.5 | **Booking messages**: `EnquiryMessage` (author, body, created_at, `is_internal`). Customer reads and posts on their booking; staff reply from the dashboard inbox; internal staff notes stay hidden; email notification each way | Must | Thread visible to both sides; internal messages never reach the customer API |
| M5C.6 | **Quotes**: `Quote` (enquiry, amount in GHS, description, optional PDF, valid until, status sent/accepted/declined). Publisher+ sends from the dashboard; the customer accepts or declines in the portal; accepting moves the enquiry to `booked` and logs it | Should | Status changes logged; expired quote can't be accepted |
| M5C.7 | **Reference files**: customer uploads briefs, mood boards and scripts to their booking (presigned upload, same limits as the media library, private: not in the public media library) | Should | Files visible only to that customer and staff |
| M5C.8 | **Leave a review**: once a booking is `completed`, the customer submits a testimonial (quote, role, consent to publish). It enters the **review queue as in_review**; a Publisher approves it before it appears on the site | Should | Never auto-published; real customer reviews are flagged `is_demo=False` |
| M5C.9 | Account management: edit profile, change password, delete account (anonymises their enquiries and messages instead of deleting staff records) | Should | Deletion test: bookings kept for staff, personal data removed |
| M5C.10 | Dashboard side: customer column and filter in the enquiry inbox, message thread with reply box, "send quote" action, customer list (Administrator) | Must | Staff can run a whole booking conversation from the dashboard |
| M5C.11 | Test-mode login `customer@e2e.test` with two seeded bookings (one with a message thread and a sent quote) | Must | Partner's e2e suite can sign in as a customer |

**Could (only if everything above is done):** private **client delivery galleries**, where Bezaleel uploads final photos and video previews to a booking and the customer views, favourites and downloads them. It's the most useful feature for a media company, and also the largest, so it's left until last.

**Handoff:** the partner builds `/account` (sign up, sign in, verify, reset, my bookings, booking detail with timeline, messages, quote response, review form) and adds the thread and quote screens to the dashboard inbox.

### M5A: Analytics, insights and impressions (Should, ~5h; turns every visit, click and engagement into decisions)

Every page view, click and engagement is recorded **first-party, inside our own system**, then turned into dashboard insights that answer real business questions:
- Which work wins clients?
- Where do good enquiries come from?
- Where does the booking form lose people?
- What should go on the homepage?

**Design rules**
- **Built in, not bolted on.** No Google Analytics. The data lives in our database, the insights live in our dashboard, and every event can be tied to the content and enquiries it relates to.
- **Privacy by design: no cookies, no stored IPs, no personal data in events.** A visitor is an anonymous ID made from a hash of IP + browser + a **salt that rotates daily**. The salt is discarded, so visitors can't be followed across days or identified. Respect Do Not Track / Global Privacy Control. No consent banner is needed for this kind of measurement, but **confirm with Bezaleel** against their data-protection obligations and state it in the privacy note.
- **Collection path matches the architecture.** Page views are recorded **server-side by the frontend server** in each page loader (nothing for ad-blockers to strip). Browser interactions (clicks, video, scroll, form steps) are batched by a small script to the frontend's own `/events` route, which forwards them to Django with the shared secret and the visitor's IP. Django never gets browser traffic.
- **Clean data:** drop bots (user-agent list plus no JavaScript events), exclude signed-in staff, drop preview and e2e traffic, cap events per visitor per minute.
- **Retention:** raw events kept 90 days; daily rollups kept indefinitely (`rollup_analytics` command, run daily by the host's cron).

**What we capture**

| Category | Events |
|---|---|
| Visits | `page_view` (path, content type + ID, referrer, UTM source/medium/campaign, device class, browser, country from the host's geo header), `engaged_time` (heartbeat while the tab is visible), `scroll_depth` (25/50/75/100%) |
| Impressions | `impression` when a project, service or testimonial card is actually seen (≥50% visible for 1s), plus its list position, so click-through rate per card can be measured |
| Clicks | `cta_click` (which button, where), `nav_click`, `card_click`, `filter_used` (service / medium chosen), `outbound_click` (WhatsApp, phone, email, Instagram, YouTube…), `share_click`, `download` |
| Media | `video_play`, `video_progress` (25/50/75%), `video_complete`, `gallery_open`, `gallery_image_view` |
| Booking funnel | `form_view`, `form_start`, `field_completed` (field name only, never its value), `form_error` (field + rule), `form_submit`, `form_abandon` |
| Portal | `account_signup`, `quote_viewed`, `quote_accepted`, `message_sent`, `review_submitted` |

**Attribution:** each enquiry stores its session's first-touch and last-touch source/UTM, landing page, and the projects and services viewed before booking. Enquiries, quotes and bookings can then be traced back to the content and channels that produced them.

**Insights in the dashboard**

| View | Answers |
|---|---|
| **Overview** | Visitors, sessions, page views, engaged time, bounce rate, enquiries, **visit-to-enquiry conversion**, each compared with the previous period; "on site now" |
| **Acquisition** | Which sources, social platforms and campaigns bring visitors, and which bring **enquiries and bookings** (not just traffic); by device and country |
| **Content performance** | Top projects, services, posts and reels by views, impressions → click-through, engaged time, scroll depth, video completion; **"content that converts"**: work viewed in sessions that led to an enquiry |
| **Booking funnel** | View → start → each field → submit, with drop-off per step, the fields with the most errors, time to complete |
| **Engagement** | CTA click rates, filter usage (a demand signal for services), outbound WhatsApp/phone/email clicks, gallery and video engagement |
| **Enquiries and revenue** | Enquiries by service, budget band, location and lead time; pipeline conversion (new → quoted → booked); staff response time; accepted-quote value by service and source |
| **Customers** | Sign-ups, repeat customers, reviews submitted and approved |
| **Insight cards** | Plain-English, rule-based findings with a suggested action, e.g. "Live streaming views are up 45% this week but enquiries are flat: check the CTA on that page", "58% of booking forms are abandoned at the budget field", "Visitors from WhatsApp book 3× more often than visitors from Instagram", "This project keeps visitors longest: feature it on the homepage" |
| **Per-item stats** | Each project, service and post editor shows its own views, click-through, engaged time and the enquiries it contributed to |

Controls: date range picker, period comparison, filters (source, device, country, content), CSV export, and an optional **weekly digest email** to Administrators.

| # | Task | Priority | Done when |
|---|---|---|---|
| M5A.1 | `analytics` app: `Event` (type, timestamp, visitor hash, session ID, path, content type + ID, referrer domain, UTM fields, device class, browser, country, `value` JSON with indexes on time, type and content), `DailyStat` rollups, daily salt store | Must | Migrations; no field can hold an IP, name, email or form value |
| M5A.2 | `POST /api/v1/analytics/events/`: frontend-server only (shared secret required), batches of ≤ 25 events, schema-validated per type, `bulk_create`, bot/staff/preview filtering, per-visitor rate cap, always `202` | Must | Tests: missing secret → 403; bad event dropped, good ones kept; an IP is never stored |
| M5A.3 | Session derivation (30-minute inactivity) and enquiry attribution (first/last touch, landing page, content viewed) written on `POST /enquiries/` | Must | An enquiry shows the source and projects that led to it |
| M5A.4 | `dashboard/analytics/overview/`, `acquisition/`, `content/`, `funnel/`, `engagement/`, `enquiries/`, `customers/` with `?from=&to=&compare=&source=&device=&country=`; computed with DB aggregation, cached 5 minutes; `realtime/` (last 5 minutes, uncached) | Must | Every staff role can view; query-count and response-time checks on seeded data |
| M5A.5 | Per-item stats on the dashboard detail endpoints (`stats` block on project, service, post) | Should | Editors see how their content performs |
| M5A.6 | Insight-card rules engine: about 10 rules over the aggregates (spikes and drops, funnel leaks, channel conversion gaps, top-converting content not featured, slow staff response, quote win rate by service), each with a severity, a sentence and a suggested action | Should | Rules unit-tested with fixed data; cards listed at `dashboard/analytics/insights/` |
| M5A.7 | `analytics/export/` (CSV per view; Publisher+), `rollup_analytics` (daily) and `purge_analytics` (90-day retention) commands | Should | Commands idempotent; retention test |
| M5A.8 | Weekly digest email to Administrators (top numbers + insight cards) | Could | Needs the mail provider (question 6) |
| M5A.9 | Seed 60 days of **realistic demo analytics**, clearly flagged as demo, so the dashboard isn't empty in front of judges; `--flush-demo` removes it | Must | Charts and insight cards show meaningful data after `seed_demo` |

**Handoff:** the partner adds server-side page-view recording in loaders, a small client tracker (impressions via IntersectionObserver, clicks via `data-track` attributes, video, scroll and form events), the `/events` forwarding route, and the analytics screens with charts in the dashboard.

### M6: Pages + journal (Should, ~1.5h)

| # | Task | Done when |
|---|---|---|
| M6.1 | Page (path, reserved paths rejected), Post (reading minutes) | Migrations committed |
| M6.2 | Public `/pages/?path=`, `/posts/`, `/posts/{slug}/` | Published-only; path normalisation tested |
| M6.3 | Dashboard CRUD + workflow + preview for pages and posts | Same rules as M3.4 |

### M7: Dashboard extras (Should, ~1h)

| # | Task | Done when |
|---|---|---|
| M7.1 | `overview/` (counts, in-review queue, recent enquiries, recent activity) | One call fills the dashboard landing page |
| M7.2 | `users/` management (Administrator): create, change role, deactivate; last-admin and self guards | Tests for both guards |
| M7.3 | `activity/` list with filters | Administrator only |

### M8: Test mode + seed (Must, ~2h)

| # | Task | Done when |
|---|---|---|
| M8.1 | `seed_demo`: deterministic, idempotent, `is_demo=True`, fictional testimonials, real Bezaleel-specific copy, 1 draft + 1 in-review project; `--flush-demo` | Running twice changes nothing |
| M8.2 | `seed_media/`: small licensed images, each source recorded | Listed in `docs/THIRD_PARTY.md` |
| M8.3 | `create_e2e_users` (editor/publisher/admin `@e2e.test`), `e2e_server --port` | `python manage.py e2e_server --settings=core.settings_e2e --port 8099` serves a fresh, seeded API |
| M8.4 | Partner points Playwright at `e2e_server` instead of the mock | Their e2e suite passes against the real backend |

### M9: Hardening, docs, demo (Must, ~2h)

| # | Task | Done when |
|---|---|---|
| M9.1 | `check --deploy` clean except accepted items; `pip-audit` clean | Recorded in README |
| M9.2 | Real mail provider in `MAILERS` (or accept console and say so) | `mail.E001` resolved or documented |
| M9.3 | README sections (security, roles, env table, deploy, known limitations); `docs/API.md`; `docs/CMS_GUIDE.md` with the partner; `docs/THIRD_PARTY.md`; `docs/DEMO_SCRIPT.md` | All committed |
| M9.4 | Judge accounts per role in production; credentials only in the submission form | Logins verified |
| M9.5 | Rehearse the demo script twice on production; record a 2-minute fallback video | Both runs clean |

## 5. Handoff timeline with the partner

| After | The partner can… | You need from them |
|---|---|---|
| M0 | Generate types from the live schema | Frontend host decided (Vercel URL for `FRONTEND_URL`) |
| M1 | Build login + dashboard shell | Agreement on token storage (httpOnly cookies on their server) |
| M2 | Build media library + image components | Their production origin for bucket CORS |
| M3 | Build portfolio/services/showreel + editors + preview route | `/preview` route on their side |
| M4 | Replace mock `/site/` and `/home/` | — |
| M5 | Build booking/contact + inbox | `X-Client-IP` + `X-Frontend-Secret` forwarding; the shared secret set on both hosts |
| M5C | Build the `/account` customer portal and the dashboard's message, quote and customer screens | The frontend URLs for the email links (verify, reset, booking) |
| M5A | Record page views in loaders, add the client tracker and `/events` forwarding route, build the analytics screens and charts | The geo header their host provides (e.g. country), and `data-track` names agreed for buttons and cards |
| M8 | Run e2e against the real backend | Their Playwright `webServer` config |

## 6. Cut list (in order, if time runs short)

1. M7.3 activity list endpoint (keep the log itself; the overview still shows recent activity)
2. M5A "Could" digest email, then M5A.5 per-item stats and M5A.7 export. Keep ingestion, attribution, the insight views, insight cards and demo analytics: they're the decision-making value.
3. M5C "Could" delivery galleries, then M5C.9 account deletion UI (keep the anonymising logic), M5C.7 reference files and M5C.6 quotes, in that order. Keep accounts, my bookings, messages and reviews: they're what makes customers part of the project.
4. M6 journal (posts). Keep pages, because About is in the brief's page list.
5. Reject action (keep submit/publish/unpublish)
6. Presigned upload in production (fall back to direct multipart for small images, and say so in the CMS guide)
7. XLSX export (keep CSV, which the brief accepts)

**Never cut:** roles enforced server-side, publish/unpublish + preview, media alt text, enquiries + export, seed/test mode, the live demo path.

## 7. Working rules

- One milestone per branch (`backend/m1-auth-roles`, …), PR, merge once the gate is green
- Commits grouped per app/feature, staged by name, no co-author lines
- Contract changes: add freely; rename or remove only after telling the partner (their Zod schemas fail loudly)
- Every new endpoint: a schema annotation, a permission test, and a published-only test where relevant

## 8. Open questions (blockers marked ★)

| # | Question | Who decides | Blocks |
|---|---|---|---|
| ★1 | Submission deadline and demo time | Organiser | The schedule and the cut list |
| ★2 | Backend host: Render or Railway | You + partner | M0.4 |
| ★3 | Bucket: Cloudflare R2 or S3, and its public domain | You | M2.3, M2.6 |
| 4 | GHS budget bands for the enquiry form | You + partner (+ client) | M5 seed |
| 5 | Which real Bezaleel photos, footage and logo we may use, and who supplies them | Client | M8.2, design marks |
| ★6 | Mail provider for enquiry and customer emails (verification, password reset, updates) | You | M5C, M9.2 |
| 7 | Frontend production URL | Partner | `FRONTEND_URL`, bucket CORS, preview links, customer email links |
| 8 | Should customers also be able to sign in with Google, or is email + password enough? | You + partner | M5C.2 |
| 9 | Is cookieless, anonymous analytics acceptable under Bezaleel's data-protection obligations, and who writes the privacy note? | Client | M5A launch |
| 10 | Which country/city source: the frontend host's geo header, or none | You + partner | M5A.2 |

## 9. Risks

| Risk | Mitigation |
|---|---|
| Free-tier cold start during judging | Wake via `/api/health/` before the demo; consider a paid instance for demo day |
| Contract drift breaks the partner's Zod parsing | Schema check in the gate; announce every rename |
| Large photo uploads fail through serverless | Presigned direct-to-bucket uploads (M2.3) |
| All visitors share one IP behind the frontend server | Real-IP throttles with the shared secret (M1.4) |
| Hook line endings on Windows | `.gitattributes` (M0.2) |
| Analytics stores personal data by accident | Schema allows no IP, name, email or form values; daily-rotating salt discarded; tests assert it |
| Event volume slows the database | Batched inserts, indexes, 5-minute cached aggregates, daily rollups, 90-day raw retention |
| Empty analytics in front of judges | Seed 60 days of flagged demo analytics (M5A.9) |
| Customer accounts expose other people's bookings | Verified email before linking guest bookings; object-level permission tests on every `/account/` endpoint |
| Time | Milestones end demo-able; cut list in §6 |
