# Submission docs, judge access and the live demo

Contents: 1. What the brief requires · 2. README · 3. CMS user guide · 4. Third-party declaration · 5. Demo script · 6. Final-hour checklist

## 1. What the brief requires (§9)

Deployed site URL, **CMS (dashboard) URL**, secure judging access, Git repository, technical documentation, **CMS user guide**, design files where applicable, and a **declaration of third-party assets and tools**. Plus a live demo of a content change being published.

The backend owner writes `Bezaleel-Media-Backend/README.md`, `Bezaleel-Media-Backend/docs/API.md`, `Bezaleel-Media-Backend/docs/CMS_GUIDE.md` (with the partner, since it describes their screens), `docs/THIRD_PARTY.md` (shared) and `docs/DEMO_SCRIPT.md`. Start these in the afternoon, not at the deadline.

## 2. `Bezaleel-Media-Backend/README.md`

1. **What this is:** one paragraph, plus the architecture diagram from SKILL.md
2. **Stack and versions:** from `pip freeze` of the deployed build
3. **Local setup** (copy-pasteable, tested on Windows and macOS):
   ```
   cd Bezaleel-Media-Backend
   python -m venv .venv
   .venv\Scripts\activate        # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt -r requirements-dev.txt
   copy .env.example .env        # macOS/Linux: cp
   python manage.py migrate
   python manage.py createcachetable
   python manage.py setup_roles
   python manage.py seed_demo
   python manage.py createsuperuser
   python manage.py runserver
   ```
4. **Test mode:** the `e2e_server` command and the test logins table
5. **Quality gate:** ruff, pytest, the pre-push hook, and how to enable it
6. **Environment variables:** a table mirroring `.env.example`, with a purpose for each
7. **API:** a link to `/api/docs/` and `docs/API.md`
8. **Roles and permissions:** the table from `dashboard-api.md` §1
9. **Security measures:** the checklist from `security-deploy.md` §4. Judges score security; make it visible.
10. **Deployment:** build and start commands, services used
11. **Known limitations:** stated honestly, e.g. "published items are edited in place; no revision history"

## 3. `Bezaleel-Media-Backend/docs/CMS_GUIDE.md` (for a non-technical Bezaleel staff member)

Write task-first, in plain words, with a screenshot per task once the dashboard exists:
- Logging in, and what each role can do
- Adding a project: upload images (with good alt text, and examples of good versus bad), pick services and medium, write the case study, set a focal point, **Preview**, **Submit for review**
- Publishing and unpublishing (Publisher)
- Changing the homepage hero, headings and featured work
- Editing menus
- Media library: collections, tags, finding images missing alt text, why some images can't be deleted (they're in use)
- Enquiries: statuses, assigning, notes, exporting to Excel
- Site settings: contact details, social links, logo, default share image
- Users: adding a teammate, changing a role, deactivating
- Troubleshooting: "my change isn't showing" (is it published?), expired preview links

## 4. `docs/THIRD_PARTY.md` (declaration)

| Item | Type | Source / licence | Used for |
|---|---|---|---|
| Django, DRF, SimpleJWT, drf-spectacular, django-filter, django-environ, django-storages, boto3, Pillow, nh3, openpyxl, WhiteNoise, gunicorn, psycopg | Library | BSD/MIT/Apache (check each) | Backend |
| ruff, pytest, pytest-django | Dev tool | MIT | Quality gate |
| Each image or video in `seed_media/` | Media | Owner + licence + URL | Demo content |
| Fonts, icons (from the partner) | Asset | Licence | Frontend |
| AI tools (e.g. Claude) | Tool | n/a | Name what they were used for (e.g. scaffolding, review). The brief permits AI but expects refinement, so being upfront reads better than hiding it |
| Hosting (Render/Railway, Vercel, Cloudflare R2) | Service | n/a | Deployment |

Add a **"Demonstration data"** section: every seeded item is flagged `is_demo` and labelled on the site; testimonial names are fictional; `seed_demo --flush-demo` removes it all.

## 5. `docs/DEMO_SCRIPT.md` (rehearse it at least twice on the deployed stack)

1. *(Before judges arrive)* Wake the backend via `/api/health/`. Log in to the dashboard in one tab and open the public site in another. Run `seed_demo` if the data drifted.
2. Show the public site briefly: homepage, portfolio filter by service, a case study, the booking form.
3. **Submit an enquiry** on the site → switch to the dashboard → it's at the top of the inbox → change its status → **Export to Excel** and open the file.
4. As **Editor**: open the seeded draft project → fix the summary → upload an image with alt text and set its focal point → **Preview** (real design, draft banner) → **Submit for review**. Point out that the Publish button isn't available to this role.
5. As **Publisher**: the overview shows 1 item in review → **Publish** → refresh the public portfolio → **it's there**. That's the moment the brief asks for.
6. Change the homepage hero heading → refresh home → changed. **Unpublish** the project → refresh → gone.
7. Show the activity log (Administrator): who did what, when.
8. *(If asked about security)* Roles enforced server-side, throttling, validation, sanitisation, export injection guard. Show `README` §9.

Keep a fallback: a 2-minute screen recording of the same flow, in case the venue Wi-Fi fails.

## 6. Final-hour checklist

- [ ] Deployed backend and frontend on `main`; health check green
- [ ] Judge accounts per role created in production; credentials only in the submission form
- [ ] The demo script ran end-to-end on production today
- [ ] `check --deploy`, the test gate and `pip-audit` clean
- [ ] README, API.md, CMS_GUIDE.md, THIRD_PARTY.md committed
- [ ] No `.env`, database files, `e2e_media/` or debugging leftovers in git
- [ ] The repo link in the organisers' spreadsheet points at the right repository
