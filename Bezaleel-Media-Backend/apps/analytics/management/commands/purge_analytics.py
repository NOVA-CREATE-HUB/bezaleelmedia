from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.analytics.models import DailySalt, Event, Session

RETENTION_DAYS = 90


class Command(BaseCommand):
    help = "Delete raw events older than 90 days and every salt older than today. Safe to rerun."

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(days=RETENTION_DAYS)
        events, _ = Event.objects.filter(created_at__lt=cutoff).delete()
        sessions, _ = Session.objects.filter(last_seen_at__lt=cutoff).delete()
        salts, _ = DailySalt.objects.filter(date__lt=timezone.localdate()).delete()
        self.stdout.write(f"Deleted {events} events, {sessions} visits and {salts} old salts.")
