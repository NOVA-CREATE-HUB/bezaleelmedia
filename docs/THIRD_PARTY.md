# Third-party assets, libraries, services and demo data

This is the declaration the hackathon brief asks for. It lists everything in the submission that the team did not make.

## Demonstration content

Everything the site shows before the studio adds real work is demonstration content.

- Every demo row in the database has `is_demo = true`. The API returns that flag, and `python manage.py seed_demo --flush-demo` removes the rows once real content is in.
- Demo clients, projects, people and testimonials are **fictional**. Each name ends in "(demo)", for example "Harvest Chapel International (demo)" and "Rev. Kwesi Addo (demo)". No real person or company is quoted or named as a client.
- Demo analytics (`--with-analytics`) are generated traffic, so the analytics screens have something to show. They don't describe real visitors.
- Demo copy was written for this project to describe the kind of work Bezaleel Media does. It doesn't claim any of it as real past work.

## Photos and video

The backend seed ships **no images or video**. The frontend team supplies licensed media and attaches it in the dashboard.
Credits for the media the website uses are kept with the files in [`web/public/demo/CREDITS.txt`](../web/public/demo/CREDITS.txt). These include:

- Wikimedia Commons photos and showreel clips under **CC BY-SA 4.0**, credited by author with links.
- Team-supplied photos marked **"Source and licence: TO CONFIRM"**. **These must be confirmed or replaced before submission.**

The Bezaleel Media logo and brand marks in `web/public/brand/` belong to Bezaleel Media Production and are used with its permission for this site.

## Fonts

| Font | Licence | Source |
|---|---|---|
| Manrope | SIL Open Font License 1.1 | `@fontsource-variable/manrope` |
| Cormorant Garamond | SIL Open Font License 1.1 | `@fontsource/cormorant-garamond` |
| IBM Plex Mono | SIL Open Font License 1.1 | `@fontsource/ibm-plex-mono` |

## Backend libraries (`Bezaleel-Media-Backend/requirements.txt`)

| Package | Licence | Used for |
|---|---|---|
| Django | BSD-3-Clause | Web framework |
| Django REST Framework | BSD-3-Clause | The API |
| djangorestframework-simplejwt | MIT | Login tokens |
| drf-spectacular | BSD-3-Clause | OpenAPI schema and API docs |
| django-filter | BSD-3-Clause | List filters |
| django-environ | MIT | Settings from environment variables |
| django-storages, boto3 | BSD-3-Clause, Apache-2.0 | Media bucket and presigned uploads |
| Pillow | MIT-CMU (HPND) | Image sizes and blur placeholders |
| nh3 | MIT | Rich-text sanitising |
| openpyxl | MIT | Excel exports |
| WhiteNoise | MIT | Static files |
| Gunicorn | MIT | Production server |
| psycopg | LGPL-3.0 | PostgreSQL driver |

Development only: pytest, pytest-django and ruff (MIT).

## Frontend libraries (`web/package.json`)

| Package | Licence | Used for |
|---|---|---|
| React, React DOM | MIT | UI |
| React Router (with `@react-router/node`, `serve`, `dev`) | MIT | Server-rendered site and dashboard |
| Zod | MIT | Validating API responses and forms |
| isbot | Unlicense | Bot detection |
| Tailwind CSS | MIT | Styling |
| Vite, Vitest | MIT | Build and unit tests |
| Playwright, `@axe-core/playwright` | Apache-2.0, MPL-2.0 | End-to-end and accessibility tests |
| TypeScript, ESLint | Apache-2.0, MIT | Type and lint checks |
| `@vercel/react-router` | Apache-2.0 | Vercel deployment adapter |

## Services

| Service | Used for |
|---|---|
| Vercel | Hosting the website and dashboard |
| Render | Hosting the API, PostgreSQL and the daily analytics job |
| Cloudflare R2 (S3-compatible) | Media storage |
| An SMTP provider (chosen at deploy time) | Enquiry and account emails |
| GitHub | Source control and pull requests |

No third-party analytics, trackers or advertising scripts are used. Visitor analytics are built in and store no personal data.

## AI tools

The team used AI coding assistants (Claude Code) to help write code, tests and documentation. The team reviewed every change, and every change passed the automated quality gate before it was merged.
No AI-generated images, video or voices are used on the site.
