import shutil
from pathlib import Path

from django.conf import settings
from django.core.management import BaseCommand, CommandError, call_command
from django.db import connections


class Command(BaseCommand):
    help = "Reset the test database, load demo data and test logins, then serve."
    requires_system_checks = []

    def add_arguments(self, parser):
        parser.add_argument("--port", type=int, default=8099)
        parser.add_argument("--no-serve", action="store_true", help="Reset and seed only.")
        parser.add_argument("--with-analytics", action="store_true")

    def handle(self, *args, port, no_serve, with_analytics, **options):
        if not getattr(settings, "E2E_MODE", False):
            raise CommandError("Refusing to run: use --settings=core.settings_e2e")
        connections.close_all()  # Windows can't delete an open SQLite file
        Path(settings.DATABASES["default"]["NAME"]).unlink(missing_ok=True)
        shutil.rmtree(settings.MEDIA_ROOT, ignore_errors=True)
        call_command("migrate", interactive=False, verbosity=0)
        call_command("createcachetable", verbosity=0)
        call_command("seed_demo", with_analytics=with_analytics, verbosity=0)
        call_command("create_e2e_users")
        if not no_serve:
            call_command("runserver", f"127.0.0.1:{port}", use_reloader=False)
