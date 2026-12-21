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
| M8 | Run e2e against the real backend | Their Playwright `webServer` config |

## 6. Cut list (in order, if time runs short)

1. M7.3 activity list endpoint (keep the log itself; the overview still shows recent activity)
2. M6 journal (posts). Keep pages, because About is in the brief's page list.
3. Reject action (keep submit/publish/unpublish)
4. Presigned upload in production (fall back to direct multipart for small images, and say so in the CMS guide)
5. XLSX export (keep CSV, which the brief accepts)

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
| 6 | Mail provider for enquiry notifications (or console for the demo) | You | M9.2 |
| 7 | Frontend production URL | Partner | `FRONTEND_URL`, bucket CORS, preview links |

## 9. Risks

| Risk | Mitigation |
|---|---|
| Free-tier cold start during judging | Wake via `/api/health/` before the demo; consider a paid instance for demo day |
| Contract drift breaks the partner's Zod parsing | Schema check in the gate; announce every rename |
| Large photo uploads fail through serverless | Presigned direct-to-bucket uploads (M2.3) |
| All visitors share one IP behind the frontend server | Real-IP throttles with the shared secret (M1.4) |
| Hook line endings on Windows | `.gitattributes` (M0.2) |
| Time | Milestones end demo-able; cut list in §6 |
