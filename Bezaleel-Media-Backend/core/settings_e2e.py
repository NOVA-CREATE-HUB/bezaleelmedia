"""Test-mode settings for pytest and the frontend's end-to-end suite.

Usage: python manage.py <command> --settings=core.settings_e2e
Never use these settings in production.
"""

import os

# settings.py requires SECRET_KEY; provide a test-only value before importing it.
os.environ.setdefault("SECRET_KEY", "e2e-only-not-secret-padded-to-32-plus-bytes")

from .settings import *  # noqa: E402, F403
from .settings import BASE_DIR, REST_FRAMEWORK, env  # noqa: E402

E2E_MODE = True
DEBUG = True
SECRET_KEY = "e2e-only-not-secret-padded-to-32-plus-bytes"
ALLOWED_HOSTS = ["127.0.0.1", "localhost", "testserver"]

# settings.py enables production hardening when DEBUG is off in the environment;
# test mode runs over plain HTTP, so turn it back off regardless of .env.
SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_HSTS_SECONDS = 0

DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "e2e.sqlite3"}}
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

USE_S3 = False
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
MEDIA_ROOT = BASE_DIR / "e2e_media"
MEDIA_URL = "/media/"

MAILERS = {"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}}
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # fast; test only

FRONTEND_SHARED_SECRET = "e2e-shared-secret"
E2E_PASSWORD = env("E2E_PASSWORD", default="Bezaleel-e2e-2026!")

REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {
        "anon": "10000/hour",
        "enquiries": "1000/hour",
        "login": "1000/min",
        "account": "1000/hour",
        "events": "10000/min",
    },
}
