from datetime import timedelta

import pytest
from django.core import mail
from django.urls import reverse
from django.utils import timezone

from apps.clients.models import Testimonial as Review
from apps.common.tests.factories import make_user
from apps.customers.models import EnquiryMessage, Quote
from apps.enquiries.models import BudgetRange, BudgetRangeSet, Enquiry
from apps.media_library.tests.helpers import png_file

pytestmark = pytest.mark.django_db


def booking_for(user, **extra):
    return Enquiry.objects.create(
        kind="booking", name="Ama Mensah", email=user.email, description="Convention stream",
        customer=user, **extra,
    )  # fmt: skip


def detail_url(booking):
    return reverse("account-booking", args=[booking.reference])


def test_list_and_detail_hide_staff_only_data(customer_client):
    booking = booking_for(
        customer_client.user, internal_notes="Budget is tight", client_ip="1.2.3.4"
    )
    EnquiryMessage.objects.create(enquiry=booking, body="Call them Friday", is_internal=True)
    EnquiryMessage.objects.create(enquiry=booking, body="Thanks, we'll call you")
    r = customer_client.get(reverse("account-bookings"))
    assert [b["reference"] for b in r.data] == [booking.reference]
    r = customer_client.get(detail_url(booking))
    assert r.status_code == 200
    assert "internal_notes" not in r.data and "client_ip" not in r.data
    assert [m["body"] for m in r.data["messages"]] == ["Thanks, we'll call you"]
    assert r.data["timeline"][0] == {
        "status": "new", "label": "Received", "reached": True, "current": True,
    }  # fmt: skip


def test_other_customers_booking_is_404(customer_client):
    other = make_user("Customer", email="other@example.test")
    booking = booking_for(other)
    assert customer_client.get(detail_url(booking)).status_code == 404


def test_signed_in_booking_attaches_customer(customer_client):
    from rest_framework_simplejwt.tokens import RefreshToken

    from apps.enquiries.tests.test_enquiries import booking as valid_booking

    rs = BudgetRangeSet.objects.create(name="Rates")
    band = BudgetRange.objects.create(range_set=rs, max_amount=5000, order=0)
    rs.activate()
    token = str(RefreshToken.for_user(customer_client.user).access_token)
    customer_client.force_authenticate(user=None)
    customer_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    r = customer_client.post(
        reverse("enquiries"),
        valid_booking(budget=band.pk),
        format="json",
    )  # fmt: skip
    assert r.status_code == 201, r.data
    assert Enquiry.objects.get(reference=r.data["reference"]).customer == customer_client.user


def test_stale_token_still_books_as_guest(api_client):
    api_client.credentials(HTTP_AUTHORIZATION="Bearer not-a-token")
    r = api_client.post(
        reverse("enquiries"),
        {"kind": "contact", "name": "Kofi", "email": "kofi@example.test",
         "description": "Hello there, we would like to talk about a film.", "consent": True},
        format="json",
    )  # fmt: skip
    assert r.status_code == 201, r.data
    assert Enquiry.objects.get(reference=r.data["reference"]).customer is None


def test_customer_message_notifies_staff(
    customer_client, django_capture_on_commit_callbacks, settings
):
    settings.ENQUIRY_NOTIFY_EMAILS = ["studio@example.test"]
    booking = booking_for(customer_client.user)
    url = reverse("account-booking-messages", args=[booking.reference])
    with django_capture_on_commit_callbacks(execute=True):
        r = customer_client.post(url, {"body": "Can we add a drone?"}, format="json")
    assert r.status_code == 201
    assert r.data["from_customer"] and r.data["author_name"] == "You"
    assert booking.reference in mail.outbox[-1].subject


def test_staff_thread_internal_notes_and_reply(
    publisher_client, django_capture_on_commit_callbacks
):
    customer = make_user("Customer", email="ama@example.test")
    booking = booking_for(customer)
    url = f"/api/v1/dashboard/enquiries/{booking.pk}/messages/"
    with django_capture_on_commit_callbacks(execute=True):
        publisher_client.post(
            url, {"body": "Check drone permit", "is_internal": True}, format="json"
        )
        r = publisher_client.post(url, {"body": "Yes, drones are fine."}, format="json")
    assert r.status_code == 201
    assert len(mail.outbox) == 1 and mail.outbox[0].to == ["ama@example.test"]
    assert len(publisher_client.get(url).data) == 2


def test_quote_send_accept_books(publisher_client, django_capture_on_commit_callbacks):
    customer = make_user("Customer", email="ama@example.test")
    booking = booking_for(customer)
    with django_capture_on_commit_callbacks(execute=True):
        r = publisher_client.post(
            f"/api/v1/dashboard/enquiries/{booking.pk}/quotes/",
            {"amount": "12500.00", "description": "Two-camera stream, one day",
             "valid_until": str(timezone.localdate() + timedelta(days=14))},
            format="json",
        )  # fmt: skip
    assert r.status_code == 201, r.data
    booking.refresh_from_db()
    assert booking.status == "quoted"
    assert "12,500.00" in mail.outbox[-1].body

    from rest_framework.test import APIClient

    client = APIClient()
    client.force_authenticate(customer)
    r = client.post(
        reverse("account-quote-respond", args=[booking.reference, r.data["id"]]),
        {"decision": "accept"}, format="json",
    )  # fmt: skip
    assert r.status_code == 200
    booking.refresh_from_db()
    assert booking.status == "booked"
    assert r.data["timeline"][3]["current"] is True


def test_editor_cannot_send_quote(editor_client):
    booking = booking_for(make_user("Customer", email="ama@example.test"))
    r = editor_client.post(
        f"/api/v1/dashboard/enquiries/{booking.pk}/quotes/",
        {"amount": "100", "description": "x", "valid_until": str(timezone.localdate())},
        format="json",
    )
    assert r.status_code == 403


def test_expired_quote_cannot_be_accepted(customer_client):
    booking = booking_for(customer_client.user, status="quoted")
    quote = Quote.objects.create(
        enquiry=booking, amount=100, description="x",
        valid_until=timezone.localdate() - timedelta(days=1),
    )  # fmt: skip
    r = customer_client.post(
        reverse("account-quote-respond", args=[booking.reference, quote.pk]),
        {"decision": "accept"}, format="json",
    )  # fmt: skip
    assert r.status_code == 400
    assert "expired" in r.data["non_field_errors"][0]


def test_reference_file_upload_and_delete(customer_client):
    booking = booking_for(customer_client.user)
    url = reverse("account-booking-files", args=[booking.reference])
    r = customer_client.post(url, {"file": png_file(), "note": "Mood board"}, format="multipart")
    assert r.status_code == 201, r.data
    assert r.data["note"] == "Mood board"
    r = customer_client.delete(
        reverse("account-booking-file", args=[booking.reference, r.data["id"]])
    )
    assert r.status_code == 204


def test_review_only_after_completion_goes_to_queue(customer_client):
    booking = booking_for(customer_client.user)
    url = reverse("account-booking-review", args=[booking.reference])
    body = {"quote": "They captured our convention beautifully.", "consent_to_publish": True}
    assert customer_client.post(url, body, format="json").status_code == 400
    booking.status = "completed"
    booking.save()
    r = customer_client.post(url, body, format="json")
    assert r.status_code == 201
    review = Review.objects.get(enquiry=booking)
    assert review.status == "in_review" and review.submitted_by == customer_client.user
    assert customer_client.post(url, body, format="json").status_code == 400


def test_status_change_emails_customer(publisher_client, django_capture_on_commit_callbacks):
    booking = booking_for(make_user("Customer", email="ama@example.test"))
    with django_capture_on_commit_callbacks(execute=True):
        r = publisher_client.patch(
            f"/api/v1/dashboard/enquiries/{booking.pk}/", {"status": "in_progress"}, format="json"
        )
    assert r.status_code == 200
    assert mail.outbox[-1].to == ["ama@example.test"]


def test_customer_list(admin_client_api, editor_client):
    booking_for(make_user("Customer", email="ama@example.test"))
    r = admin_client_api.get(reverse("dashboard-customers"))
    assert r.status_code == 200
    assert r.data["results"][0]["bookings"] == 1
    assert editor_client.get(reverse("dashboard-customers")).status_code == 403
