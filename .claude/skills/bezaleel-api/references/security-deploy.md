# Settings, security and deployment

Contents: 1. settings.py · 2. Real-IP throttling behind the frontend server · 3. Storage (R2/S3) · 4. Security checklist · 5. Deploy (Render or Railway) · 6. Health check

## 1. settings.py (env-driven, one file + `settings_e2e.py`)

```python
from datetime import timedelta
from pathlib import Path
import environ

BASE_DIR = Path(__file__).resolve().parent.parent
env = environ.Env(DEBUG=(bool, False), USE_S3=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("SECRET_KEY")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])   # only for the fallback Django admin
E2E_MODE = False

AUTH_USER_MODEL = "authentication.User"          # create before the first migrate
TIME_ZONE = "Africa/Accra"
USE_TZ = True
LANGUAGE_CODE = "en-gb"

DATABASES = {"default": env.db("DATABASE_URL", default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}")}
DATABASES["default"]["CONN_MAX_AGE"] = 60

CACHES = {"default": {"BACKEND": "django.core.cache.backends.db.DatabaseCache",
                      "LOCATION": "cache_table"}}   # shared across gunicorn workers → throttles actually hold

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    # … Django defaults (sessions/csrf/auth/messages only matter for the fallback admin)
]

FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")
FRONTEND_SHARED_SECRET = env("FRONTEND_SHARED_SECRET", default="")
ADMIN_URL = env("ADMIN_URL", default="django-admin/")

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",   # page_size 12, max 50
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend",
                                "rest_framework.filters.SearchFilter",
                                "rest_framework.filters.OrderingFilter"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_CLASSES": ["apps.common.throttling.ClientAnonRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"anon": "600/hour", "enquiries": "5/hour", "login": "5/min"},
    "EXCEPTION_HANDLER": "apps.common.exceptions.handler",   # converts IntegrityError/ProtectedError → 400/409 human messages
}
SPECTACULAR_SETTINGS = {"TITLE": "Bezaleel Media API", "VERSION": "1.0.0",
                        "SERVE_INCLUDE_SCHEMA": False, "COMPONENT_SPLIT_REQUEST": True}

MAILERS = {"default": {"BACKEND": env("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")}}  # Django 6.1: MAILERS replaces EMAIL_BACKEND
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="no-reply@localhost")

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 3600            # short on purpose during the hackathon
    SECURE_REFERRER_POLICY = "same-origin"
    X_FRAME_OPTIONS = "DENY"
```

`COMPONENT_SPLIT_REQUEST=True` makes spectacular emit separate request and response types (e.g. `cover` is an ID on write but an Image on read). That keeps the partner's generated types honest.

Don't install `django-cors-headers` for the API: the browser never calls Django. The only CORS config needed is on the **bucket** (§3).

## 2. Real-IP throttling behind the frontend server

Every request comes from the frontend server's IP, so a plain per-IP throttle would make all visitors share one bucket. The frontend sends `X-Client-IP` + `X-Frontend-Secret`. Trust the IP only when the secret matches.

```python
# apps/common/throttling.py
import hmac, ipaddress
from django.conf import settings
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, SimpleRateThrottle


class ForwardedClientIPMixin:
    def get_ident(self, request):
        secret = settings.FRONTEND_SHARED_SECRET
        sent = request.META.get("HTTP_X_FRONTEND_SECRET", "")
        ip = request.META.get("HTTP_X_CLIENT_IP", "").strip()
        if secret and sent and hmac.compare_digest(sent, secret) and ip:
            try:
                return str(ipaddress.ip_address(ip))
            except ValueError:
                pass
        return super().get_ident(request)


class ClientAnonRateThrottle(ForwardedClientIPMixin, AnonRateThrottle):
    pass


class ClientScopedRateThrottle(ForwardedClientIPMixin, ScopedRateThrottle):
    pass


class LoginRateThrottle(ForwardedClientIPMixin, SimpleRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        email = str(request.data.get("email", "")).lower()[:254]
        return self.cache_format % {"scope": self.scope, "ident": f"{self.get_ident(request)}:{email}"}
```

The enquiry view uses `throttle_classes = [ClientScopedRateThrottle]` with `throttle_scope = "enquiries"`. Login uses `[LoginRateThrottle]`. Store the same trusted IP on `Enquiry.client_ip`.

The cache must be shared (`DatabaseCache` above, after `python manage.py createcachetable`). With the default LocMemCache, each gunicorn worker counts separately, and the limit silently multiplies.

## 3. Storage (R2/S3)

```python
if env("USE_S3"):
    STORAGES = {
        "default": {"BACKEND": "storages.backends.s3.S3Storage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }
    AWS_ACCESS_KEY_ID = env("AWS_ACCESS_KEY_ID")
    AWS_SECRET_ACCESS_KEY = env("AWS_SECRET_ACCESS_KEY")
    AWS_STORAGE_BUCKET_NAME = env("AWS_STORAGE_BUCKET_NAME")
    AWS_S3_ENDPOINT_URL = env("AWS_S3_ENDPOINT_URL", default=None)   # R2: https://<account>.r2.cloudflarestorage.com
    AWS_S3_REGION_NAME = env("AWS_S3_REGION_NAME", default="auto")
    AWS_S3_CUSTOM_DOMAIN = env("AWS_S3_CUSTOM_DOMAIN", default=None) # public bucket domain, e.g. media.example.com
    AWS_QUERYSTRING_AUTH = False          # public media URLs, no expiring signatures in HTML
    AWS_S3_FILE_OVERWRITE = False
    AWS_S3_OBJECT_PARAMETERS = {"CacheControl": "public, max-age=31536000, immutable"}
else:
    STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }
    MEDIA_ROOT = BASE_DIR / "media"
    MEDIA_URL = "/media/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATIC_URL = "/static/"
```

**Bucket CORS** (required for presigned browser uploads): allow origin `FRONTEND_URL` (plus `http://localhost:5173` in dev), methods `PUT`, `GET`, `HEAD`, header `Content-Type`. Without this, uploads fail in the browser with a CORS error that looks like a backend bug.

Media keys are UUID-based and never overwritten, so the year-long immutable cache is safe.

## 4. Security checklist (judged under "security"; show it in the README)

- [ ] `DEBUG=False`, a strong `SECRET_KEY` from env, `ALLOWED_HOSTS` exact
- [ ] `python manage.py check --deploy` clean
- [ ] Default DRF permission is `IsAuthenticated`; public views opt in with `AllowAny`
- [ ] Roles enforced server-side (tests prove an Editor gets `403` on publish, export and settings)
- [ ] JWT: 30-minute access, rotating refresh with blacklist, logout revokes
- [ ] Login throttled per IP + email; generic error message (no account enumeration)
- [ ] Enquiry throttled per real visitor IP; honeypot; full server-side validation
- [ ] Rich text sanitised with `nh3`; uploads allow-listed by type and size, re-checked after upload; server-generated keys
- [ ] CSV/XLSX export formula-injection guard
- [ ] Fallback Django admin at a non-default `ADMIN_URL`, superusers only
- [ ] Secrets only in env; `.env` in `.gitignore`; `.env.example` with dummy values
- [ ] No stack traces to clients (custom exception handler; `DEBUG=False`)
- [ ] `pip-audit -r requirements.txt` clean (run once before submission)

## 5. Deploy (Render or Railway; both work the same way)

`Bezaleel-Media-Backend/build.sh`:
```sh
#!/usr/bin/env bash
set -o errexit
pip install -r requirements.txt
python manage.py collectstatic --no-input
python manage.py migrate --no-input
python manage.py createcachetable
python manage.py setup_roles
python manage.py seed_demo          # idempotent; drop once real content replaces demo
```
Start command: `gunicorn core.wsgi --workers 3 --timeout 60 --access-logfile -`. The 60s timeout leaves room for `process_image` on big photos.

Service settings:
- Root directory `Bezaleel-Media-Backend`
- Python version pinned (`PYTHON_VERSION` env var or `.python-version`)
- Managed Postgres attached via `DATABASE_URL`
- Every variable from `.env.example` set in the dashboard

Deploy **in the first hour**, then after every merge to `main`.

**Free-tier cold starts.** Free web services may sleep after inactivity, and the first request can take 30+ seconds. Before judging, hit `/api/health/` to wake it, or use a paid instance for demo day. A spinner during the live demo costs UX marks.

**Judge accounts** (production): create one user per role with strong, unique passwords, and give them to the organisers through the submission form, never in the repo. Remove or deactivate them after judging.

## 6. Health check

`GET /api/health/` (AllowAny, no auth, not throttled): runs `SELECT 1` and a storage `exists()` check. It returns `{"status": "ok", "db": true, "storage": true}` or a `503` with which one failed. Use it as the platform health-check path and the pre-demo wake-up call.
