"""Django settings for the Bezaleel Media API.

Every environment-specific value comes from environment variables (or a local
`.env` file, never committed). See `.env.example` for the full list.
Test mode overrides live in `core/settings_e2e.py`.
"""

from datetime import timedelta
from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(DEBUG=(bool, False), USE_S3=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")

# Core
SECRET_KEY = env("SECRET_KEY")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])  # fallback Django admin only
# Test logins (create_e2e_users) are refused unless E2E_MODE is on. Hackathon demo
# deployments turn it on so judges get the documented logins; real launches leave it off.
E2E_MODE = env.bool("E2E_MODE", default=False)
E2E_PASSWORD = env("E2E_PASSWORD", default="")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third party
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "drf_spectacular",
    # Project apps
    "apps.authentication",
    "apps.common",
    "apps.media_library",
    "apps.services",
    "apps.clients",
    "apps.portfolio",
    "apps.pages",
    "apps.blog",
    "apps.enquiries",
    "apps.customers",
    "apps.analytics",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "core.urls"
WSGI_APPLICATION = "core.wsgi.application"
ASGI_APPLICATION = "core.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# Database: Postgres in production via DATABASE_URL, SQLite locally.
DATABASES = {"default": env.db("DATABASE_URL", default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}")}
DATABASES["default"]["CONN_MAX_AGE"] = 60

# Shared cache so throttle counts hold across gunicorn workers.
# Run `python manage.py createcachetable` once per database.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "cache_table",
    }
}

# Auth
AUTH_USER_MODEL = "authentication.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Internationalisation
LANGUAGE_CODE = "en-gb"
TIME_ZONE = "Africa/Accra"
USE_I18N = True
USE_TZ = True

# Static and media files
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
USE_S3 = env("USE_S3")

if USE_S3:
    STORAGES = {
        "default": {"BACKEND": "storages.backends.s3.S3Storage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }
    AWS_ACCESS_KEY_ID = env("AWS_ACCESS_KEY_ID")
    AWS_SECRET_ACCESS_KEY = env("AWS_SECRET_ACCESS_KEY")
    AWS_STORAGE_BUCKET_NAME = env("AWS_STORAGE_BUCKET_NAME")
    AWS_S3_ENDPOINT_URL = env("AWS_S3_ENDPOINT_URL", default=None)
    AWS_S3_REGION_NAME = env("AWS_S3_REGION_NAME", default="auto")
    AWS_S3_CUSTOM_DOMAIN = env("AWS_S3_CUSTOM_DOMAIN", default=None)
    AWS_QUERYSTRING_AUTH = False
    AWS_S3_FILE_OVERWRITE = False
    AWS_S3_OBJECT_PARAMETERS = {"CacheControl": "public, max-age=31536000, immutable"}
else:
    STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }
    MEDIA_ROOT = BASE_DIR / "media"
    MEDIA_URL = "/media/"
# Without a bucket, Django serves uploads itself (SERVE_MEDIA=True, e.g. on a Railway volume).
SERVE_MEDIA = env.bool("SERVE_MEDIA", default=False)

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Integration with the frontend server
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")
FRONTEND_SHARED_SECRET = env("FRONTEND_SHARED_SECRET", default="")
ADMIN_URL = env("ADMIN_URL", default="django-admin/")

# Django REST Framework. Secure by default: every view needs an authenticated
# user unless it opts in with AllowAny.
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    # Staff-only unless a view opts in (AllowAny for public, IsCustomer for the portal).
    "DEFAULT_PERMISSION_CLASSES": ["apps.common.permissions.IsStaffMember"],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",
    "PAGE_SIZE": 12,
    "EXCEPTION_HANDLER": "apps.common.exceptions.handler",
    # JSON only; frees ?format= for the enquiry export (csv / xlsx).
    "URL_FORMAT_OVERRIDE": None,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Keyed on the visitor IP forwarded by the frontend server (apps/common/throttling.py).
    # "anon" is generous: until the frontend forwards X-Client-IP, all visitors share its IP.
    "DEFAULT_THROTTLE_CLASSES": ["apps.common.throttling.ClientAnonRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "120/min",
        "enquiries": "5/hour",
        "login": "5/min",
        "account": "10/hour",
        "events": "600/min",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Bezaleel Media API",
    "DESCRIPTION": "Public content API and staff dashboard API for Bezaleel Media Production.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SERVE_PERMISSIONS": ["rest_framework.permissions.AllowAny"],
    "COMPONENT_SPLIT_REQUEST": True,
    "ENUM_NAME_OVERRIDES": {
        "PublishStatusEnum": "apps.common.models.Publishable.Status",
        "MediaKindEnum": "apps.media_library.models.MediaAsset.Kind",
        "EnquiryKindEnum": "apps.enquiries.models.Enquiry.Kind",
        "EnquiryStatusEnum": "apps.enquiries.models.Enquiry.Status",
        "TrafficChannelEnum": "apps.analytics.models.Channel",
        "DeviceClassEnum": "apps.analytics.models.Device",
    },
}

# Email (Django 6.1+ MAILERS). With EMAIL_HOST set, mail goes out over SMTP (any provider:
# Brevo, Mailgun, Google Workspace...). Without it, emails print to the console, which is
# fine locally but means no mail is sent in production (check --deploy flags mail.E001).
if env("EMAIL_HOST", default=""):
    MAILERS = {
        "default": {
            "BACKEND": "django.core.mail.backends.smtp.EmailBackend",
            "OPTIONS": {
                "host": env("EMAIL_HOST"),
                "port": env.int("EMAIL_PORT", default=587),
                "username": env("EMAIL_HOST_USER", default=""),
                "password": env("EMAIL_HOST_PASSWORD", default=""),
                "use_tls": env.bool("EMAIL_USE_TLS", default=True),
                "timeout": 10,
            },
        }
    }
else:
    MAILERS = {"default": {"BACKEND": "django.core.mail.backends.console.EmailBackend"}}
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="no-reply@localhost")
# Fallback staff recipients for new enquiries (site settings take precedence).
ENQUIRY_NOTIFY_EMAILS = env.list("ENQUIRY_NOTIFY_EMAILS", default=[])

# Production hardening
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=3600)  # raise after launch
    # Subdomains and preload stay off: the API lives on a shared host (onrender.com) and
    # Bezaleel's own domain may have subdomains that aren't on HTTPS yet. Turn them on
    # only once the final domain is settled. check --deploy reports W005/W021 until then.
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", default=False)
    SECURE_HSTS_PRELOAD = env.bool("SECURE_HSTS_PRELOAD", default=False)
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_REFERRER_POLICY = "same-origin"
    X_FRAME_OPTIONS = "DENY"
