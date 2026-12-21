# Bezaleel Media: backend (Django + DRF)

The API and CMS backend for the Bezaleel Media Production website. The frontend in `../web` calls it server-to-server: the public site reads published content, and the custom dashboard uses the staff API.

The build playbook for this backend is the `bezaleel-api` skill in `../.claude/skills/bezaleel-api/`.

## Layout

```
core/                  Django project: settings, settings_e2e, urls, health check
apps/authentication/   Custom user model (login by email)
conftest.py            Shared pytest fixtures
```

## Local setup

```
cd Bezaleel-Media-Backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
copy .env.example .env          # macOS/Linux: cp .env.example .env
```

In `.env`, set `SECRET_KEY` to a long random string. Leave `DATABASE_URL` out to use SQLite locally.

```
python manage.py migrate
python manage.py createcachetable
python manage.py createsuperuser
python manage.py runserver
```

- API docs (Swagger): http://127.0.0.1:8000/api/docs/
- OpenAPI schema: http://127.0.0.1:8000/api/schema/
- Health check: http://127.0.0.1:8000/api/health/
- Fallback Django admin (superusers only): http://127.0.0.1:8000/django-admin/ (set `ADMIN_URL` in production)

## Quality gate

```
python -m ruff check .
python -m ruff format --check .
python manage.py makemigrations --check --dry-run --settings=core.settings_e2e
python -m pytest
```

The shared pre-push hook (`../.githooks/pre-push`) runs these automatically. Enable it once per clone:

```
git config core.hooksPath .githooks
```

## Environment variables

See `.env.example`. Never commit `.env`.
