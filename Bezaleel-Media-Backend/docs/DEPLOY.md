# Deploying the API (Render + Postgres + R2)

The repo root holds `render.yaml`, a Render blueprint that creates the web service and a Postgres database. Secrets are never in the file: Render asks for them when you apply the blueprint.

## 1. Media bucket (Cloudflare R2)

1. Create a bucket, e.g. `bezaleel-media`, and enable its public URL (or attach a custom domain).
2. Create an R2 API token with **Object Read & Write** on that bucket. Note the access key, secret key and the S3 endpoint (`https://<account-id>.r2.cloudflarestorage.com`).
3. Add a CORS policy so the dashboard can upload straight to the bucket:

```json
[
  {
    "AllowedOrigins": ["https://<frontend-domain>"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

## 2. Render

1. In Render: **New → Blueprint**, pick this repository. It reads `render.yaml`.
2. Fill in the prompted values:

| Variable | Value |
|---|---|
| `ALLOWED_HOSTS` | `<service>.onrender.com` (plus any custom domain) |
| `CSRF_TRUSTED_ORIGINS` | `https://<service>.onrender.com` (Django admin fallback only) |
| `FRONTEND_URL` | `https://<frontend-domain>` (used in preview and email links) |
| `FRONTEND_SHARED_SECRET` | A long random string, shared only with the frontend server |
| `ADMIN_URL` | A hard-to-guess path ending in `/`, e.g. `studio-3f9a/` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | From the R2 token |
| `AWS_STORAGE_BUCKET_NAME` | The bucket name |
| `AWS_S3_ENDPOINT_URL` | The R2 S3 endpoint |
| `AWS_S3_CUSTOM_DOMAIN` | The bucket's public domain, without `https://` |
| `EMAIL_HOST`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | Your mail provider's SMTP details (port 587 with TLS is the default; set `EMAIL_PORT` / `EMAIL_USE_TLS` to change). Leave `EMAIL_HOST` empty and emails are only printed to the logs. |
| `DEFAULT_FROM_EMAIL` | e.g. `Bezaleel Media <no-reply@<domain>>` |
| `ENQUIRY_NOTIFY_EMAILS` | Comma-separated staff addresses |

3. Apply. `build.sh` installs packages, collects static files, migrates, creates the cache table and sets up the roles.

## 3. After the first deploy

```bash
# Render shell on the web service
python manage.py createsuperuser          # fallback admin only
python manage.py seed_demo --with-analytics   # demo content + 60 days of demo analytics, all flagged is_demo
```

When real content is in, remove the demo rows with `python manage.py seed_demo --flush-demo`.

Then create one dashboard account per role for the judges from the dashboard's Users screen, with strong unique passwords, and hand them over only through the submission form.

## 4. Checks

- `https://<service>.onrender.com/api/health/` returns `{"status": "ok", ...}`
- `https://<service>.onrender.com/api/docs/` loads
- `python manage.py check --deploy` shows no errors. Expected until you decide otherwise:
  - `mail.E001` while `EMAIL_HOST` is empty (no email is sent): set the SMTP variables to clear it.
  - `security.W005` / `security.W021` (HSTS subdomains and preload): off on purpose until the final domain is settled; turn them on with `SECURE_HSTS_INCLUDE_SUBDOMAINS=true` and `SECURE_HSTS_PRELOAD=true`.

Send the frontend partner the `/api/docs/` and `/api/schema/` URLs and the `FRONTEND_SHARED_SECRET` (privately).

## 5. Scheduled jobs

Add a Render **cron job** (same repo, root `Bezaleel-Media-Backend`, same env vars) running daily:

```bash
python manage.py rollup_analytics && python manage.py purge_analytics
```
