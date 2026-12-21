# Bezaleel Media API guide

This guide is for developers who call the API, mainly the frontend server.
The OpenAPI schema at `/api/schema/` is the source of truth for every field. You can browse it at `/api/docs/`.
This guide covers what the schema can't: how the pieces fit together, the headers the frontend must send, and the flows that span several calls.

## Base URLs

| Prefix | Who calls it | Auth |
|---|---|---|
| `/api/v1/` | Frontend server, for public pages | None |
| `/api/v1/dashboard/` | Frontend server, for signed-in staff | Staff JWT |
| `/api/v1/account/` | Frontend server, for signed-in customers | Customer JWT |
| `/api/health/` | Uptime checks | None |

Browsers never call Django directly, so Django sends no CORS headers.
The one exception is media files: browsers upload them straight to the bucket with a presigned URL (see "Media uploads" below).

## Conventions

- JSON with snake_case fields. Dates are ISO 8601, in Africa/Accra time.
- Public URLs use slugs. Dashboard URLs use numeric ids.
- Lists are paginated: `count`, `next`, `previous`, `results`. Use `?page=` and `?page_size=` (at most 50 on public lists, 200 on dashboard lists).
- Public responses send `Cache-Control: no-cache`, so a publish shows on the next page load.
- The public API returns published content only. Drafts are reachable only through a preview token.

## Errors

| Status | When | Body |
|---|---|---|
| 400 | Invalid input | `{"field": ["Human-readable message"]}`; `non_field_errors` for the form as a whole |
| 401 | Missing or expired token | `{"detail": "..."}` |
| 403 | The role doesn't allow the action | `{"detail": "Your role doesn't allow this action."}` |
| 404 | Not found, or not published | `{"detail": "Not found."}` |
| 429 | Rate limited | `{"detail": "..."}`, plus a `Retry-After` header |

Every message is written for the person using the site, so the frontend can show it as it is.

## Headers the frontend server sends

All visitors reach Django from the frontend server's address.
The frontend tells Django about the real visitor through these headers.
Django trusts them only when `X-Frontend-Secret` matches `FRONTEND_SHARED_SECRET` (checked in constant time).

| Header | Value | Used for |
|---|---|---|
| `X-Frontend-Secret` | The shared secret | Authenticates the headers below |
| `X-Client-IP` | The visitor's IP address | Per-visitor rate limits; the daily anonymous visitor ID |
| `X-Client-UA` | The visitor's User-Agent | Device, browser and bot detection |
| `X-Client-Country` | Two-letter country code (e.g. from Vercel's `x-vercel-ip-country`) | Country reports |
| `X-Client-DNT` | `1` when the browser sends Do Not Track or `Sec-GPC` | Analytics events are dropped |
| `X-Client-Staff` | `1` when the visitor is signed in to the dashboard | Analytics events are dropped |
| `X-Preview` | `1` when the page is rendered in preview mode | Analytics events are dropped |

Send all of them on public calls and event batches.
If the secret is missing or wrong, rate limits fall back to the frontend server's own IP and events are refused.
That fallback is safe, but every visitor then shares one rate limit.

## Rate limits

| Scope | Limit |
|---|---|
| Public reads | 120 a minute per visitor |
| Enquiry form | 5 an hour per visitor |
| Logins (staff and customer) | 5 a minute per visitor |
| Account actions (sign-up, password reset, resend verification) | 10 an hour per visitor |
| Analytics events | 600 a minute per visitor; at most 25 events a batch and 120 stored a minute |

## Public endpoints

| Method and path | Returns |
|---|---|
| `GET /site/` | Branding, contact details, social links, menus, default SEO |
| `GET /home/` | Homepage hero, sections and featured items |
| `GET /services/`, `GET /services/{slug}/` | Services |
| `GET /projects/`, `GET /projects/{slug}/` | Portfolio. Filter by `service` (slug), `medium` (`photo`, `video` or `mixed`) or `featured` |
| `GET /showreel/` | The showreel video and its highlights |
| `GET /clients/` | Client logos and published testimonials |
| `GET /posts/`, `GET /posts/{slug}/` | Journal posts. Filter by `service`; search with `search` |
| `GET /pages/?path=/about/` | A page by its path |
| `GET /enquiries/options/` | Services, budget bands and timeline choices for the booking form |
| `POST /enquiries/` | Submit a booking. Returns a `reference` such as `BZL-2026-0042` |
| `POST /analytics/events/` | A batch of visitor events (see "Analytics events") |
| `GET /preview/?content_type=…&token=…` | One unpublished item in its public detail shape |

The booking form also has a hidden field, `website`, as a spam trap.
Leave it empty. If it is filled in, the API replies as if the booking succeeded but stores nothing.
If the request carries a valid customer token, the enquiry is linked to that customer.

## Staff dashboard

### Sign-in

| Call | Notes |
|---|---|
| `POST /dashboard/auth/login/` `{email, password}` | Returns `access` (30 minutes) and `refresh` (1 day) |
| `POST /dashboard/auth/refresh/` `{refresh}` | Returns new tokens. The old refresh token is blacklisted |
| `POST /dashboard/auth/logout/` `{refresh}` | Blacklists the refresh token |
| `GET /dashboard/me/` | The user, their `role` and their `permissions`. Use this to hide buttons |
| `POST /dashboard/me/password/` | Change own password |

Store both tokens in httpOnly cookies on the frontend domain.
A failed login returns one generic message, whether the email exists or not.

### Content and the publishing workflow

Services, projects, posts and pages share one pattern under `/dashboard/{type}/`:

| Call | Who | Effect |
|---|---|---|
| `GET`, `POST`, `PATCH`, `DELETE` | Editor and up (delete: Publisher) | CRUD. New items are always drafts |
| `POST {id}/submit/` | Editor and up | draft → in_review |
| `POST {id}/publish/` | Publisher and up | → published; shows on the site immediately |
| `POST {id}/unpublish/` | Publisher and up | → draft; gone from the site immediately |
| `POST {id}/reject/` `{note}` | Publisher and up | in_review → draft, with a note for the editor |
| `POST {id}/preview-link/` | Editor and up | `{url, token, expires_at}`, valid for one hour |
| `POST {type}/reorder/` `{ids}` | Editor and up | Sets the display order |

Editors can't edit published items. Asked to, the API returns 403 with a message saying who can.
Each detail response includes a `stats` block of views and engagement for that item.

Other dashboard resources:
- `/home/` and `/home/preview-link/`
- `/menus/` and `/menus/{location}/`
- `/settings/`
- `/clients/` and `/testimonials/`
- `/media/`, `/collections/`, `/videos/`
- `/enquiries/`, `/customers/`, `/budget-bands/`
- `/users/`, `/activity/`, `/overview/`
- `/analytics/…`

### Preview

1. The dashboard calls `POST {id}/preview-link/` and opens the returned `url` (`{FRONTEND_URL}/preview?content_type=…&token=…`).
2. The frontend's preview route calls `GET /api/v1/preview/?content_type=…&token=…` and renders the result with the normal page template, sending `X-Preview: 1`.
3. Tokens are signed and expire after an hour. An expired token returns 403 with a message to open a new preview.

### Media uploads

1. `POST /dashboard/media/upload-url/` with `{filename, content_type, size, kind}`. The API checks the type and size, then returns a presigned PUT URL and a `key`. With local storage it returns `method: "direct"` instead, and the file is sent as `file` in step 3.
2. The browser PUTs the file straight to the bucket.
3. `POST /dashboard/media/` with `{key, alt_text, …}`. The API re-checks the stored file, then builds five WebP sizes, a blur placeholder and the focal point.

Alt text is required unless `is_decorative` is true.
`GET /dashboard/media/{id}/usages/` lists where a file is used. A file that is in use can't be deleted.

### Enquiries

| Call | Who |
|---|---|
| `GET /dashboard/enquiries/` (filter by status, service, date; search) | Editor and up |
| `PATCH /dashboard/enquiries/{id}/` `{status, assigned_to, internal_notes}` | Editor and up. Moving to in_progress, quoted, booked or completed emails the customer |
| `GET /dashboard/enquiries/export/?format=csv\|xlsx` | Publisher and up. Keeps the list's filters. Cells are guarded against formula injection |
| `GET /dashboard/enquiries/stats/` | Editor and up |
| `…/{id}/messages/`, `…/{id}/quotes/`, `…/{id}/files/` | Editor and up. The conversation with the customer |

### Budget bands

Budget bands are versioned.
Duplicate the active version, edit the copy, then `POST /dashboard/budget-bands/{id}/activate/`.
Older versions stay readable for the enquiries that used them. Only Administrators can change them.

### Users and activity (Administrators)

- `/dashboard/users/`: invite staff (by role), change a role, deactivate an account, `POST {id}/send-password-link/`.
- You can't demote yourself. The last active Administrator can't be demoted or deactivated.
- `/dashboard/activity/`: every write, with who did it, what and when.

## Customer portal

| Call | Notes |
|---|---|
| `POST /account/register/` | Sends a verification email |
| `POST /account/verify-email/` `{token}` | Verifies the email. Guest bookings made with the same email are linked only at this point |
| `POST /account/verify-email/resend/` | |
| `POST /account/password-reset/`, `…/confirm/` | Reset by email; the response is the same whether the email exists or not |
| `POST /account/auth/login/`, `…/refresh/`, `…/logout/` | Customer tokens. Staff tokens are refused here, and customer tokens on the dashboard |
| `GET /account/me/`, `POST /account/me/password/` | |
| `GET /account/bookings/`, `GET /account/bookings/{reference}/` | Own bookings only; another customer's reference returns 404 |
| `GET`/`POST …/{reference}/messages/` | Messages with the studio |
| `POST …/{reference}/quotes/{id}/respond/` `{decision: accept\|decline}` | |
| `GET`/`POST …/{reference}/files/`, `DELETE …/files/{id}/` | Reference files, uploaded the same presigned way as media |
| `POST …/{reference}/review/` | A testimonial, after the project is complete. A Publisher approves it before it goes live |

## Analytics events

The frontend batches events and posts them from its server:

```json
POST /api/v1/analytics/events/
{"events": [
  {"type": "page_view", "path": "/work/harvest-convention-2025",
   "referrer": "https://www.instagram.com/", "utm": {"source": "instagram"},
   "occurred_at": "2026-12-20T10:15:00+00:00"},
  {"type": "impression", "path": "/work", "content_type": "project", "object_id": 12},
  {"type": "video_progress", "path": "/", "value": {"percent": 50}}
]}
```

- `type` is one of the event types in the schema, such as `page_view`, `engaged_time`, `cta_click`, `card_click`, `video_play`, `form_start` or `form_abandon`.
- `content_type` is one of `project`, `service`, `post`, `page`, `testimonial`, `video` or `client`. `impression` and `card_click` need `object_id`.
- Events with an unknown type, or a value of the wrong shape, are dropped without an error. The response reports how many were accepted and dropped.
- Nothing personal is stored: no IP address, no cookies, no form contents. The visitor ID is a hash that changes every day.
- The enquiry form's attribution is recorded on the server when the enquiry is created, so don't send `enquiry` events.

## Test mode

`python manage.py e2e_server` builds a fresh SQLite database with the demo content and test logins, then serves on port 8099.
Point the frontend's Playwright tests at it. The test logins are listed in `DEMO_LOCAL_ACCOUNTS.md`.
The command refuses to run unless `E2E_MODE` is on (it is on in `core.settings_e2e`), so it can't touch production data.
