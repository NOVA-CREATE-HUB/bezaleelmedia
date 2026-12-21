from datetime import timedelta

import pytest
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone

from apps.analytics import classify
from apps.analytics.models import DailySalt, EnquiryAttribution, Event, Session

pytestmark = pytest.mark.django_db

SECRET = "test-frontend-secret-1234567890"
PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Safari/604.1 Mobile"


@pytest.fixture(autouse=True)
def frontend_secret(settings):
    settings.FRONTEND_SHARED_SECRET = SECRET


def headers(ip="41.66.1.2", ua=PHONE, **extra):
    return {
        "HTTP_X_FRONTEND_SECRET": SECRET,
        "HTTP_X_CLIENT_IP": ip,
        "HTTP_X_CLIENT_UA": ua,
        "HTTP_X_CLIENT_COUNTRY": "gh",
        **extra,
    }


def send(client, events, **h):
    return client.post(
        reverse("analytics-events"), {"events": events}, format="json", **headers(**h)
    )


def test_missing_secret_is_refused(api_client):
    r = api_client.post(reverse("analytics-events"), {"events": []}, format="json")
    assert r.status_code == 403


def test_page_view_creates_session_without_storing_ip(api_client):
    r = send(api_client, [{
        "type": "page_view", "path": "/portfolio/harvest/", "content_type": "project",
        "object_id": 3, "referrer": "https://l.instagram.com/x", "utm_campaign": "harvest",
    }])  # fmt: skip
    assert r.status_code == 202 and r.data == {"accepted": 1, "dropped": 0}
    session = Session.objects.get()
    assert (session.channel, session.source, session.device, session.country) == (
        "social",
        "instagram",
        "mobile",
        "GH",
    )
    assert session.utm_campaign == "harvest" and session.page_views == 1
    stored = " ".join(str(v) for v in Session.objects.values().first().values())
    stored += " ".join(str(v) for v in Event.objects.values().first().values())
    assert "41.66.1.2" not in stored


def test_bad_events_dropped_good_kept(api_client):
    r = send(api_client, [
        {"type": "page_view", "path": "/"},
        {"type": "made_up"},
        {"type": "scroll_depth", "value": {"percent": 33}},
        {"type": "field_completed",
         "value": {"form": "booking", "field": "email", "value": "a@b.c"}},
        {"type": "impression"},
    ])  # fmt: skip
    assert r.data == {"accepted": 2, "dropped": 3}
    field = Event.objects.get(type="field_completed")
    assert field.value == {"form": "booking", "field": "email"}


def test_bots_staff_dnt_and_preview_are_dropped(api_client):
    ev = [{"type": "page_view", "path": "/"}]
    assert send(api_client, ev, ua="Googlebot/2.1").data["accepted"] == 0
    assert send(api_client, ev, HTTP_X_CLIENT_STAFF="1").data["accepted"] == 0
    assert send(api_client, ev, HTTP_X_CLIENT_DNT="1").data["accepted"] == 0
    assert send(api_client, ev, HTTP_X_PREVIEW="1").data["accepted"] == 0
    assert not Event.objects.exists()


def test_session_continues_then_splits_after_30_minutes(api_client):
    send(api_client, [{"type": "page_view", "path": "/"}])
    send(api_client, [{"type": "page_view", "path": "/services/"}])
    assert Session.objects.count() == 1
    Session.objects.update(last_seen_at=timezone.now() - timedelta(minutes=31))
    send(api_client, [{"type": "page_view", "path": "/"}])
    assert Session.objects.count() == 2


def test_visitors_differ_by_ip_and_salt_rotates(api_client):
    send(api_client, [{"type": "page_view", "path": "/"}])
    send(api_client, [{"type": "page_view", "path": "/"}], ip="41.66.9.9")
    assert Session.objects.values("visitor").distinct().count() == 2
    first = classify.visitor_hash("1.1.1.1", PHONE)
    DailySalt.objects.all().delete()
    assert classify.visitor_hash("1.1.1.1", PHONE) != first


def test_rate_cap(api_client):
    batch = [{"type": "engaged_time", "value": {"seconds": 5}}] * 25
    accepted = sum(send(api_client, batch).data["accepted"] for _ in range(6))
    assert accepted == 100  # the sixth batch passes the 120-a-minute cap


def test_enquiry_attributed_to_visit(api_client):
    from apps.enquiries.models import BudgetRange, BudgetRangeSet, Enquiry
    from apps.enquiries.tests.test_enquiries import booking

    rs = BudgetRangeSet.objects.create(name="Rates")
    band = BudgetRange.objects.create(range_set=rs, max_amount=5000, order=0)
    rs.activate()
    send(api_client, [
        {"type": "page_view", "path": "/portfolio/a/", "content_type": "project", "object_id": 7,
         "referrer": "https://wa.me/"},
        {"type": "page_view", "path": "/book/"},
    ])  # fmt: skip
    r = api_client.post(reverse("enquiries"), booking(budget=band.pk), format="json", **headers())
    assert r.status_code == 201, r.data
    a = EnquiryAttribution.objects.get(enquiry=Enquiry.objects.get(reference=r.data["reference"]))
    assert (a.first_source, a.last_channel, a.landing_path) == (
        "whatsapp",
        "social",
        "/portfolio/a/",
    )
    assert {"type": "project", "id": 7} in a.viewed
    assert Session.objects.get().converted


def test_classify_channels():
    assert classify.classify("https://www.google.com/", "", "") == ("search", "google")
    assert classify.classify("", "", "") == ("direct", "direct")
    assert classify.classify("", "Instagram", "social")[0] == "social"
    assert classify.classify("https://blog.example.org/x", "", "")[0] == "referral"
    assert classify.classify("", "meta", "cpc") == ("paid", "meta")


def test_purge_and_rollup_are_idempotent(api_client):
    send(api_client, [{"type": "page_view", "path": "/"}])
    old = timezone.now() - timedelta(days=91)
    Event.objects.update(created_at=old)
    Session.objects.update(started_at=old, last_seen_at=old)
    call_command("rollup_analytics", days=2)
    call_command("rollup_analytics", days=2)
    call_command("purge_analytics")
    call_command("purge_analytics")
    assert not Event.objects.exists() and not Session.objects.exists()
