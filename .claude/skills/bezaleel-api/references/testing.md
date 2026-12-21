# Test mode, quality gate and pre-push hook

Contents: 1. What the frontend's e2e suite needs · 2. settings_e2e.py · 3. e2e_server command · 4. Test logins · 5. pytest suite · 6. ruff · 7. Shared pre-push hook

Agreed with the partner: **nothing reaches GitHub unless both gates pass.** Their Playwright suite runs against the real backend with known data, so the backend must start in one cross-platform command with deterministic content.

## 1. What the frontend's e2e suite needs

1. One command: fresh SQLite + migrations + demo data + test logins, served on a chosen port
2. Deterministic `seed_demo` (fixed slugs, titles and dates; see `models.md` §8)
3. Known logins for Editor, Publisher and Administrator, existing **only** in test mode

`make` isn't installed on Windows by default, so the command is a Django management command:

```
cd Bezaleel-Media-Backend
python manage.py e2e_server --settings=core.settings_e2e --port 8099
```

`--settings` works the same in PowerShell, cmd, bash and Playwright's `webServer.command`. The partner's `playwright.config.ts` can point at it with `cwd: "../Bezaleel-Media-Backend"` and `url: "http://127.0.0.1:8099/api/health/"`.

## 2. `core/settings_e2e.py`

```python
from .settings import *  # noqa: F401,F403

E2E_MODE = True
DEBUG = True
SECRET_KEY = "e2e-only-not-secret"
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "e2e.sqlite3"}}
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
MEDIA_ROOT = BASE_DIR / "e2e_media"
MEDIA_URL = "/media/"
USE_S3 = False                                   # media/upload-url returns {"method": "direct"}
MAILERS = {"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}}
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]   # fast; test only
FRONTEND_SHARED_SECRET = "e2e-shared-secret"
E2E_PASSWORD = env("E2E_PASSWORD", default="Bezaleel-e2e-2026!")
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": {
    "anon": "10000/hour", "enquiries": "1000/hour", "login": "1000/min"}}
```

Serve media in e2e by adding `static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)` to `urlpatterns` when `DEBUG`. The Image serializer turns relative URLs into absolute ones with `request.build_absolute_uri`, so `/media/...` becomes `http://127.0.0.1:8099/media/...` for the frontend server.

`.gitignore`: `e2e.sqlite3`, `e2e_media/`, `.schema-check.yml`.

## 3. `apps/common/management/commands/e2e_server.py`

```python
import shutil
from pathlib import Path
from django.conf import settings
from django.core.management import BaseCommand, CommandError, call_command
from django.db import connections


class Command(BaseCommand):
    help = "Reset the e2e database, load demo data and test logins, then serve."
    requires_system_checks = []

    def add_arguments(self, parser):
        parser.add_argument("--port", type=int, default=8099)
        parser.add_argument("--no-serve", action="store_true", help="Reset and seed only.")

    def handle(self, *args, port, no_serve, **options):
        if not getattr(settings, "E2E_MODE", False):
            raise CommandError("Refusing to run: use --settings=core.settings_e2e")
        connections.close_all()                       # Windows can't delete an open SQLite file
        Path(settings.DATABASES["default"]["NAME"]).unlink(missing_ok=True)
        shutil.rmtree(settings.MEDIA_ROOT, ignore_errors=True)
        call_command("migrate", interactive=False, verbosity=0)
        call_command("setup_roles", verbosity=0)
        call_command("seed_demo", verbosity=0)
        call_command("create_e2e_users")
        if not no_serve:
            call_command("runserver", f"127.0.0.1:{port}", use_reloader=False)
```

## 4. Test logins (`create_e2e_users`)

Refuses unless `E2E_MODE`. It creates or updates these, all using the `E2E_PASSWORD` password:

| Email | Role |
|---|---|
| `editor@e2e.test` | Editor |
| `publisher@e2e.test` | Publisher |
| `admin@e2e.test` | Administrator |

The `.test` TLD can never be real. These accounts never exist in production, because the command is the only thing that creates them and it's guarded.

## 5. pytest suite (`Bezaleel-Media-Backend/apps/*/tests/`)

`pyproject.toml`:
```toml
[tool.pytest.ini_options]
DJANGO_SETTINGS_MODULE = "core.settings_e2e"
python_files = ["test_*.py"]
addopts = "-q --strict-markers"
```

Shared fixtures in `Bezaleel-Media-Backend/conftest.py`: `api_client`, `editor`, `publisher`, `administrator` (users in the right groups after `call_command("setup_roles")`), `auth(client, user)` (sets the Bearer header via `RefreshToken.for_user`), and small factories for `MediaAsset` (a 10×10 PNG generated with Pillow in memory), Service and Project.

Minimum tests (each maps to something judges probe):

| Area | Test |
|---|---|
| Published-only | Draft and in-review projects are absent from `/projects/` and 404 on detail; publishing makes them appear; unpublishing removes them |
| Preview | A valid token returns the draft with the detail shape; an expired token (`signing` with `max_age`, or time-travel via `freezegun` if added) → 403; a token for another content type → 403 |
| Roles | Editor: publish/unpublish/delete/export/settings → 403; can create a draft and submit. Publisher: publish works. Editor PATCH on a published item → 403 |
| Go-live validation | Publishing a project without a cover → 400 with a human message |
| Enquiry | Valid booking → 201 with `BZL-YYYY-NNNN`; past date, bad phone, short description, missing consent, booking without service → 400 keyed by field; honeypot → 201 and nothing stored as a real enquiry |
| Throttle | With the secret, two different `X-Client-IP`s get separate limits; without it they share one (use `override_settings` with a low rate, and call `cache.clear()` in setup) |
| Export | CSV starts with a BOM; a name of `=HYPERLINK(...)` is exported as `'=HYPERLINK(...)`; Editor → 403 |
| Media | Image without alt text → 400; decorative image allowed; usages endpoint finds block references; delete in use → 409 |
| Performance | `django_assert_max_num_queries(12)` on `/home/` and `/projects/` with seeded data |
| Schema | `call_command("spectacular", "--validate", "--fail-on-warn", "--file", tmp_path / "s.yml")` passes |

## 6. ruff (`pyproject.toml`)

```toml
[tool.ruff]
line-length = 100
target-version = "py312"
extend-exclude = ["migrations"]

[tool.ruff.lint]
select = ["E", "F", "I", "B", "UP", "DJ", "S"]
ignore = ["DJ001"]

[tool.ruff.lint.per-file-ignores]
"**/tests/**" = ["S101", "S105", "S106"]
"core/settings_e2e.py" = ["S105", "F405"]
```

## 7. Shared pre-push hook (`.githooks/pre-push` at the repo root)

```sh
#!/bin/sh
set -e
root="$(git rev-parse --show-toplevel)"

if [ -x "$root/Bezaleel-Media-Backend/.venv/Scripts/python.exe" ]; then PY="$root/Bezaleel-Media-Backend/.venv/Scripts/python.exe"
elif [ -x "$root/Bezaleel-Media-Backend/.venv/bin/python" ]; then PY="$root/Bezaleel-Media-Backend/.venv/bin/python"
else PY=python; fi

echo "== Backend gate =="
cd "$root/Bezaleel-Media-Backend"
"$PY" -m ruff check .
"$PY" -m ruff format --check .
"$PY" manage.py makemigrations --check --dry-run --settings=core.settings_e2e
"$PY" manage.py spectacular --validate --fail-on-warn --file .schema-check.yml --settings=core.settings_e2e
rm -f .schema-check.yml
"$PY" -m pytest

if [ -f "$root/web/package.json" ]; then
  echo "== Frontend gate =="
  cd "$root/web" && npm run gate      # defined by the frontend partner
fi
```

Each teammate enables it once: `git config core.hooksPath .githooks`. Git for Windows runs `sh` hooks, so this works on Windows too. Commit the file with the executable bit set (`git update-index --chmod=+x .githooks/pre-push`).

A hook can be skipped locally, so add the same steps to a GitHub Actions workflow if there's time. That's the gate judges can actually see.
