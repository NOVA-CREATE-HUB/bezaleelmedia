from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.analytics.models import DailyStat, Event
from apps.analytics.queries import Range


class Command(BaseCommand):
    help = "Store daily totals so history survives the 90-day event purge. Safe to rerun."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=2, help="How many past days to (re)build")

    def handle(self, *args, days, **options):
        today = timezone.localdate()
        written = 0
        for offset in range(1, days + 1):
            day = today - timedelta(days=offset)
            written += self.rollup(day)
        self.stdout.write(f"Rolled up {days} day(s), {written} figures.")

    def rollup(self, day) -> int:
        r = Range(day, day)
        stats = {}
        s = r.sessions().aggregate(
            sessions=Count("id"),
            visitors=Count("visitor", distinct=True),
            views=Sum("page_views"),
            engaged=Sum("engaged_seconds"),
            converted=Count("id", filter=Q(converted=True)),
        )
        names = {"views": "page_views", "engaged": "engaged_seconds"}
        for key, value in s.items():
            stats[(names.get(key, key), "")] = value or 0
        stats[("enquiries", "")] = r.enquiries().count()
        for row in r.sessions().values("channel").annotate(n=Count("id")):
            stats[("sessions_by_channel", row["channel"])] = row["n"]
        for row in r.sessions().values("source").annotate(n=Count("id")):
            stats[("sessions_by_source", row["source"][:80])] = row["n"]
        views = (
            Event.objects.filter(type="page_view", created_at__gte=r.since, created_at__lt=r.until)
            .exclude(content_type="")
            .values("content_type", "object_id")
            .annotate(n=Count("id"))
        )
        for row in views:
            stats[("content_views", f"{row['content_type']}:{row['object_id']}")] = row["n"]
        DailyStat.objects.filter(date=day).delete()
        DailyStat.objects.bulk_create(
            DailyStat(date=day, metric=m, dimension=d, value=v) for (m, d), v in stats.items()
        )
        return len(stats)
