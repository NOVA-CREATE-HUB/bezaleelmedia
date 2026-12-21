from datetime import timedelta
from decimal import Decimal

import pytest
from django.core import mail
from django.utils import timezone

from apps.common.models import ActivityLog, SiteSettings
from apps.enquiries.models import BudgetRange, BudgetRangeSet, Enquiry
from apps.portfolio.tests.factories import service

pytestmark = pytest.mark.django_db
URL = "/api/v1/enquiries/"


@pytest.fixture
def bands():
    rs = BudgetRangeSet.objects.create(name="Standard rates 2026")
    a = BudgetRange.objects.create(range_set=rs, max_amount=Decimal("5000"), order=0)
    b = BudgetRange.objects.create(
        range_set=rs, min_amount=Decimal("5000"), max_amount=Decimal("15000"), order=1
    )
    rs.activate()
    return a, b


def booking(**kw):
    s = kw.pop("service_obj", None) or service()
    data = {
        "kind": "booking",
        "name": "Akosua Boateng",
        "email": "akosua@example.test",
        "phone": "024 123 4567",
        "service": s.slug,
        "preferred_date": (timezone.localdate() + timedelta(days=30)).isoformat(),
        "location": "Kumasi",
        "description": "Two-day wedding with a same-day edit and drone coverage.",
        "consent": True,
    }
    data.update(kw)
    return data


def test_auto_labels(bands):
    a, b = bands
    assert a.label == "Under GH₵5,000"
    assert b.label == "GH₵5,000 – 15,000"


def test_booking_created_with_reference_and_snapshot(
    api_client, bands, settings, django_capture_on_commit_callbacks
):
    SiteSettings.objects.update_or_create(
        pk=1, defaults={"enquiry_notification_emails": "studio@bezaleel.test"}
    )
    with django_capture_on_commit_callbacks(execute=True):
        res = api_client.post(
            URL,
            booking(budget=bands[1].pk),
            format="json",
            HTTP_X_FRONTEND_SECRET=settings.FRONTEND_SHARED_SECRET,
            HTTP_X_CLIENT_IP="41.66.1.2",
        )
    assert res.status_code == 201, res.data
    year = timezone.now().year
    assert res.data["reference"].startswith(f"BZL-{year}-")
    e = Enquiry.objects.get()
    assert e.phone == "0241234567"
    assert e.client_ip == "41.66.1.2"
    assert (e.budget_label, e.budget_version) == ("GH₵5,000 – 15,000", "Standard rates 2026")
    assert len(mail.outbox) == 1 and e.reference in mail.outbox[0].subject


@pytest.mark.parametrize(
    ("change", "field", "message"),
    [
        ({"service": ""}, "service", "Please choose the service you're interested in."),
        (
            {"preferred_date": "2000-01-01"},
            "preferred_date",
            "Preferred date can't be in the past.",
        ),
        (
            {"phone": "12345"},
            "phone",
            "Enter a Ghana phone number like 0241234567 or +233241234567.",
        ),
        (
            {"description": "too short"},
            "description",
            "Tell us a bit more about the project (at least 20 characters).",
        ),
        ({"consent": False}, "consent", "Please agree so we can contact you about your enquiry."),
    ],
)
def test_validation_messages(api_client, bands, change, field, message):
    res = api_client.post(URL, booking(budget=bands[0].pk, **change), format="json")
    assert res.status_code == 400
    assert res.data[field] == [message]


def test_contact_needs_no_service_or_budget(api_client):
    data = booking(kind="contact", service="", phone="+233 24 123 4567")
    res = api_client.post(URL, data, format="json")
    assert res.status_code == 201, res.data
    assert Enquiry.objects.get().phone == "+233241234567"


def test_old_price_version_band_rejected(api_client, bands):
    new = BudgetRangeSet.objects.create(name="2027 rates")
    BudgetRange.objects.create(range_set=new, max_amount=Decimal("8000"))
    new.activate()
    res = api_client.post(URL, booking(budget=bands[0].pk), format="json")
    assert res.status_code == 400 and "budget" in res.data


def test_honeypot_returns_fake_success(api_client, bands):
    res = api_client.post(URL, booking(budget=bands[0].pk, website="http://spam"), format="json")
    assert res.status_code == 201 and res.data["reference"].startswith("BZL-")
    assert not Enquiry.objects.exists()


def test_sixth_booking_from_one_visitor_is_throttled(api_client, bands, settings, monkeypatch):
    from apps.common.throttling import ClientScopedRateThrottle

    monkeypatch.setattr(ClientScopedRateThrottle, "THROTTLE_RATES", {"enquiries": "5/hour"})
    headers = {
        "HTTP_X_FRONTEND_SECRET": settings.FRONTEND_SHARED_SECRET,
        "HTTP_X_CLIENT_IP": "41.66.1.9",
    }
    s = service()
    for _ in range(5):
        assert (
            api_client.post(
                URL, booking(budget=bands[0].pk, service_obj=s), format="json", **headers
            ).status_code
            == 201
        )
    res = api_client.post(URL, booking(budget=bands[0].pk, service_obj=s), format="json", **headers)
    assert res.status_code == 429
    assert res.data["detail"] == "Too many submissions. Please try again in a few minutes."
    other = {**headers, "HTTP_X_CLIENT_IP": "41.66.1.10"}
    assert (
        api_client.post(
            URL, booking(budget=bands[0].pk, service_obj=s), format="json", **other
        ).status_code
        == 201
    )


def test_options(api_client, bands):
    service("Photography")
    res = api_client.get(f"{URL}options/").data
    assert res["services"] == [{"slug": "photography", "title": "Photography"}]
    assert [b["label"] for b in res["budget_ranges"]] == ["Under GH₵5,000", "GH₵5,000 – 15,000"]
    assert res["budget_version"] == "Standard rates 2026"


def _enquiry(**kw):
    defaults = {
        "name": "Kojo",
        "email": "kojo@example.test",
        "description": "x" * 30,
        "consent": True,
    }
    defaults.update(kw)
    return Enquiry.objects.create(**defaults)


def test_inbox_patch_and_readonly_customer_data(editor_client):
    e = _enquiry()
    res = editor_client.patch(
        f"/api/v1/dashboard/enquiries/{e.pk}/",
        {"status": "in_progress", "internal_notes": "Called back", "name": "Hacked"},
        format="json",
    )
    assert res.status_code == 200
    e.refresh_from_db()
    assert (e.status, e.internal_notes, e.name) == ("in_progress", "Called back", "Kojo")
    assert ActivityLog.objects.filter(action="updated", note__contains="in_progress").exists()


def test_inbox_filters_and_search(editor_client):
    _enquiry(name="Ama", kind="contact")
    _enquiry(name="Yaw", status="booked")
    assert [
        r["name"]
        for r in editor_client.get("/api/v1/dashboard/enquiries/?kind=contact").data["results"]
    ] == ["Ama"]
    assert [
        r["name"]
        for r in editor_client.get("/api/v1/dashboard/enquiries/?search=yaw").data["results"]
    ] == ["Yaw"]
    assert "client_ip" not in editor_client.get("/api/v1/dashboard/enquiries/").data["results"][0]


def test_export_permissions_and_formula_guard(editor_client, publisher_client):
    _enquiry(name='=HYPERLINK("http://evil")')
    assert editor_client.get("/api/v1/dashboard/enquiries/export/").status_code == 403
    res = publisher_client.get("/api/v1/dashboard/enquiries/export/?format=csv")
    assert res.status_code == 200
    body = res.content.decode("utf-8")
    assert body.startswith("\ufeffReference")
    assert "'=HYPERLINK" in body
    xlsx = publisher_client.get("/api/v1/dashboard/enquiries/export/?format=xlsx")
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"
    assert ActivityLog.objects.filter(action="exported").count() == 2


def test_stats(editor_client):
    _enquiry()
    _enquiry(status="spam")
    data = editor_client.get("/api/v1/dashboard/enquiries/stats/").data
    assert data["new"] == 1 and data["this_week"] == 1


def test_budget_versions_admin_only(publisher_client, admin_client_api):
    payload = {
        "name": "2027 rates",
        "ranges": [
            {"max_amount": "6000"},
            {"min_amount": "6000", "max_amount": "20000"},
            {"min_amount": "20000"},
        ],
    }
    assert (
        publisher_client.post("/api/v1/dashboard/budget-bands/", payload, format="json").status_code
        == 403
    )
    res = admin_client_api.post("/api/v1/dashboard/budget-bands/", payload, format="json")
    assert res.status_code == 201, res.data
    assert [r["label"] for r in res.data["ranges"]] == [
        "Under GH₵6,000",
        "GH₵6,000 – 20,000",
        "Over GH₵20,000",
    ]
    act = admin_client_api.post(f"/api/v1/dashboard/budget-bands/{res.data['id']}/activate/")
    assert act.status_code == 200 and act.data["is_active"]
    dup = admin_client_api.post(
        f"/api/v1/dashboard/budget-bands/{res.data['id']}/duplicate/",
        {"name": "2028 rates"},
        format="json",
    )
    assert dup.status_code == 201 and len(dup.data["ranges"]) == 3 and not dup.data["is_active"]
    assert publisher_client.get("/api/v1/dashboard/budget-bands/").status_code == 200
