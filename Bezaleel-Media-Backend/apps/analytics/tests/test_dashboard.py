import pytest
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone

from apps.analytics.models import Session
from apps.portfolio.tests.factories import project, service

pytestmark = pytest.mark.django_db

VIEWS = ["overview", "acquisition", "content", "funnel", "engagement", "enquiries",
         "customers", "insights", "realtime"]  # fmt: skip


@pytest.fixture
def demo(db):
    from apps.enquiries.models import BudgetRange, BudgetRangeSet

    svc = service()
    for i in range(3):
        project(title=f"Demo work {i}", services=[svc])
    rs = BudgetRangeSet.objects.create(name="Rates")
    BudgetRange.objects.create(range_set=rs, max_amount=5000, order=0)
    rs.activate()
    call_command("seed_analytics", days=20, per_day=30)


@pytest.mark.parametrize("name", VIEWS)
def test_every_staff_role_can_view(name, editor_client, demo):
    r = editor_client.get(reverse(f"analytics-{name}"))
    assert r.status_code == 200, r.data


def test_customers_and_visitors_cannot_view(customer_client, api_client):
    assert customer_client.get(reverse("analytics-overview")).status_code == 403
    assert api_client.get(reverse("analytics-overview")).status_code == 401


def test_overview_has_numbers_and_demo_flag(publisher_client, demo):
    r = publisher_client.get(reverse("analytics-overview"))
    metrics = {m["key"]: m for m in r.data["metrics"]}
    assert r.data["includes_demo"] is True
    assert metrics["visitors"]["value"] > 0 and metrics["enquiries"]["value"] > 0
    assert len(r.data["series"]) == 30


def test_filters_narrow_results(publisher_client, demo):
    all_ = publisher_client.get(reverse("analytics-acquisition")).data
    mobile = publisher_client.get(reverse("analytics-acquisition"), {"device": "mobile"}).data
    assert [d["name"] for d in mobile["devices"]] == ["mobile"]
    assert sum(c["sessions"] for c in mobile["channels"]) < sum(
        c["sessions"] for c in all_["channels"]
    )


def test_bad_range_is_400(publisher_client):
    r = publisher_client.get(
        reverse("analytics-overview"), {"from": "2026-05-01", "to": "2026-04-01"}
    )
    assert r.status_code == 400


def test_funnel_and_insights_have_findings(publisher_client, demo):
    funnel = publisher_client.get(reverse("analytics-funnel")).data
    assert funnel["steps"][0]["sessions"] >= funnel["steps"][2]["sessions"] > 0
    assert funnel["abandoned_at"][0]["field"] == "budget"
    cards = publisher_client.get(reverse("analytics-insights")).data["cards"]
    assert any(c["id"] == "funnel_leak" for c in cards)
    assert all({"severity", "title", "message", "action"} <= c.keys() for c in cards)


def test_export_csv_publisher_only(publisher_client, editor_client, demo):
    url = reverse("analytics-export")
    assert editor_client.get(url, {"view": "acquisition"}).status_code == 403
    r = publisher_client.get(url, {"view": "acquisition"})
    assert r.status_code == 200 and r["Content-Type"].startswith("text/csv")
    assert "channels" in r.content.decode("utf-8-sig")


def test_flush_demo_removes_only_demo(demo):
    now = timezone.now()
    Session.objects.create(id="real", visitor="v", started_at=now, last_seen_at=now)
    call_command("seed_analytics", flush_demo=True)
    assert list(Session.objects.values_list("id", flat=True)) == ["real"]


def test_overview_query_count(publisher_client, demo, django_assert_max_num_queries):
    with django_assert_max_num_queries(20):
        publisher_client.get(reverse("analytics-overview"))


def test_project_editor_shows_stats(publisher_client, demo):
    from apps.portfolio.models import Project

    pk = Project.objects.first().pk
    r = publisher_client.get(f"/api/v1/dashboard/projects/{pk}/")
    assert {"views", "impressions", "click_through_rate", "enquiry_sessions"} <= r.data[
        "stats"
    ].keys()
